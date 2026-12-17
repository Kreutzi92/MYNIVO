"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/context";
import { createClient } from "@/lib/supabase/server";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { DEFAULT_WIDGETS, WIDGETS, widgetAllowed, widgetDef } from "@/lib/widgets";
import { MODULE_LABELS } from "@/lib/nav";
import { zMoney } from "@/lib/validation";

async function setStep(step: number) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("user_settings").update({ onboarding_step: step }).eq("user_id", user.id);
}

export async function saveProfile(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    first_name: z.string().trim().min(1, "Bitte gib deinen Vornamen ein.").max(80),
    last_name: z.string().trim().max(80).optional().default(""),
    birthday: z.string().optional().transform((v) => v || null).pipe(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable()),
  }), formToObject(fd));
  if (!p.ok) return p;
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update(p.data).eq("id", user.id);
  if (error) return dbError(error);
  await setStep(3);
  return { ok: true };
}

export async function setupHousehold(_: ActionResult | null, fd: FormData): Promise<ActionResult<{ householdId: string | null }>> {
  const p = parseForm(z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("single") }),
    z.object({
      mode: z.enum(["couple", "family", "flatshare", "patchwork"]),
      name: z.string().trim().min(1, "Gib eurem Haushalt einen Namen.").max(80),
      finance_model: z.enum(["shared_pool", "separate", "split_50_50", "income_based", "custom_percent", "fixed_contribution", "per_bill"]).default("shared_pool"),
    }),
    z.object({ mode: z.literal("join"), code: z.string().trim().toUpperCase().regex(/^[A-Z2-9]{8}$/, "Der Code hat 8 Zeichen.") }),
  ]), formToObject(fd));
  if (!p.ok) return p;
  const supabase = await createClient();
  let householdId: string | null = null;
  if (p.data.mode === "join") {
    const { data, error } = await supabase.rpc("accept_invitation", { p_code: p.data.code });
    if (error) return dbError(error);
    householdId = data;
  } else if (p.data.mode !== "single") {
    const { data, error } = await supabase.rpc("create_household", {
      p_name: p.data.name, p_type: p.data.mode, p_finance_model: p.data.finance_model,
    });
    if (error) return dbError(error);
    householdId = data;
    // Standardkalender & Einkaufsliste für den Haushalt
    const user = await requireUser();
    await supabase.from("calendars").insert({ owner_id: user.id, household_id: data, visibility: "household", name: "Familienkalender", is_default: true });
    await supabase.from("shopping_lists").insert({ owner_id: user.id, household_id: data, visibility: "household", name: "Einkaufsliste" });
  }
  await setStep(5);
  return { ok: true, data: { householdId } };
}

export async function saveModules(modules: string[]): Promise<ActionResult> {
  const allowed = Object.keys(MODULE_LABELS);
  const clean = modules.filter((m) => allowed.includes(m));
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("user_settings").update({ enabled_modules: clean, onboarding_step: 6 }).eq("user_id", user.id);
  if (error) return dbError(error);
  return { ok: true };
}

/** Legt Layouts an (persönlich + ggf. Haushalt). */
export async function ensureLayout(scope: "me" | "family", householdId: string | null, types?: string[]) {
  const user = await requireUser();
  const supabase = await createClient();
  const hh = scope === "family" ? householdId : null;
  if (scope === "family" && !hh) return;
  let q = supabase.from("dashboard_layouts").select("id").eq("user_id", user.id);
  q = hh ? q.eq("household_id", hh) : q.is("household_id", null);
  const { data: existing } = await q.maybeSingle();
  let layoutId = existing?.id;
  if (!layoutId) {
    const { data, error } = await supabase.from("dashboard_layouts")
      .insert({ user_id: user.id, household_id: hh, scope: hh ? "household" : "personal" }).select("id").single();
    if (error) return;
    layoutId = data.id;
  }
  const chosen = (types ?? DEFAULT_WIDGETS[scope]).filter((t) => widgetAllowed(widgetDef(t), scope));
  await supabase.from("dashboard_widgets").delete().eq("layout_id", layoutId);
  const rows = chosen.map((t, i) => ({ layout_id: layoutId!, widget_type: t, position: i, size: widgetDef(t)!.defaultSize, hidden: false, config: {} }));
  if (rows.length) await supabase.from("dashboard_widgets").insert(rows);
}

export async function saveDashboard(types: string[], householdId: string | null): Promise<ActionResult> {
  const valid = types.filter((t) => WIDGETS.some((w) => w.type === t));
  await ensureLayout("me", null, valid);
  if (householdId) await ensureLayout("family", householdId);
  await setStep(7);
  return { ok: true };
}

export async function saveFirstAccount(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    name: z.string().trim().min(1, "Name fehlt.").max(80),
    type: z.enum(["checking", "savings", "call_money", "cash", "credit_card", "paypal", "custom"]),
    balance: zMoney,
  }), formToObject(fd));
  if (!p.ok) return p;
  const user = await requireUser();
  const supabase = await createClient();
  const { error } = await supabase.from("accounts").insert({
    owner_id: user.id, name: p.data.name, type: p.data.type, opening_balance_cents: p.data.balance,
    is_liquid: !["savings"].includes(p.data.type),
  });
  if (error) return dbError(error);
  return { ok: true };
}

export async function completeOnboarding() {
  const user = await requireUser();
  const supabase = await createClient();
  // Persönlicher Standardkalender, falls noch nicht vorhanden
  const { data: cals } = await supabase.from("calendars").select("id").is("household_id", null).limit(1);
  if (!cals?.length) await supabase.from("calendars").insert({ owner_id: user.id, name: "Mein Kalender", is_default: true });
  const { data: layouts } = await supabase.from("dashboard_layouts").select("id").is("household_id", null).limit(1);
  if (!layouts?.length) await ensureLayout("me", null);
  await supabase.from("user_settings").update({ onboarding_completed_at: new Date().toISOString(), onboarding_step: 8 }).eq("user_id", user.id);
  revalidatePath("/", "layout");
  return { ok: true } as const;
}
