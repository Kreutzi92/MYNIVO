"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext } from "@/lib/server/context";
import { dbError, type ActionResult } from "@/lib/server/actions";
import { widgetAllowed, widgetDef } from "@/lib/widgets";

const schema = z.array(z.object({
  widget_type: z.string().max(60),
  size: z.enum(["sm", "md", "lg", "xl"]),
  hidden: z.boolean(),
})).max(40);

/** Speichert das Layout des aktuellen Bereichs (persönlich oder Haushalt) dauerhaft. */
export async function saveLayout(input: unknown): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ungültiges Layout" };
  const ctx = await getAppContext();
  const fam = ctx.scope === "family" && ctx.householdId ? ctx.householdId : null;
  const scope = fam ? "family" : "me";
  const widgets = parsed.data.filter((w) => widgetAllowed(widgetDef(w.widget_type), scope));

  let q = ctx.supabase.from("dashboard_layouts").select("id").eq("user_id", ctx.user.id);
  q = fam ? q.eq("household_id", fam) : q.is("household_id", null);
  const { data: existing } = await q.maybeSingle();
  let layoutId = existing?.id;
  if (!layoutId) {
    const { data, error } = await ctx.supabase.from("dashboard_layouts")
      .insert({ user_id: ctx.user.id, household_id: fam, scope: fam ? "household" : "personal" }).select("id").single();
    if (error) return dbError(error);
    layoutId = data.id;
  }
  const { error: delErr } = await ctx.supabase.from("dashboard_widgets").delete().eq("layout_id", layoutId);
  if (delErr) return dbError(delErr);
  if (widgets.length) {
    const { error } = await ctx.supabase.from("dashboard_widgets").insert(
      widgets.map((w, i) => ({ layout_id: layoutId!, widget_type: w.widget_type, size: w.size, hidden: w.hidden, position: i, config: {} })),
    );
    if (error) return dbError(error);
  }
  revalidatePath("/uebersicht");
  return { ok: true, message: "Dashboard gespeichert." };
}

/** Haushalts-Grundkonfiguration übernehmen bzw. setzen (Admins). */
export async function setHouseholdDefault(types: string[]): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!ctx.householdId || ctx.level < 4) return { ok: false, error: "Nur Administratoren können die Grundkonfiguration festlegen." };
  const clean = types.filter((t) => widgetDef(t)?.scopes.includes("family")).slice(0, 40);
  const { error } = await ctx.supabase.from("households").update({ dashboard_defaults: clean }).eq("id", ctx.householdId);
  if (error) return dbError(error);
  return { ok: true, message: "Als Grundkonfiguration für alle gespeichert." };
}
