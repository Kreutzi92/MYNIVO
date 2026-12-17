"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { parseDecimal, zDate, zDateOptional, zDecimal, zDecimalOptional, zUuid } from "@/lib/validation";


const dec = (msg: string) => zDecimal(msg).pipe(z.number().min(-1e11, "Wert zu klein").max(1e11, "Wert zu groß"));

const goalSchema = z.object({
  id: zUuid.optional(),
  title: z.string().trim().min(1, "Wie heißt dein Ziel?").max(120),
  description: z.string().trim().max(2000).optional(),
  category: z.enum(["health", "finance", "family", "career", "personal", "other"]),
  unit: z.string().trim().max(20).optional(),
  start_value: dec("Startwert fehlt."),
  target_value: dec("Zielwert fehlt."),
  start_date: zDate,
  target_date: zDateOptional,
  visibility: z.enum(["household", "members", "private"]).optional(),
  milestones: z.string().optional(),
}).superRefine((d, c) => {
  if (d.target_value === d.start_value) c.addIssue({ code: "custom", path: ["target_value"], message: "Zielwert muss sich vom Startwert unterscheiden." });
  if (d.target_date && d.target_date <= d.start_date) c.addIssue({ code: "custom", path: ["target_date"], message: "Zieldatum muss nach dem Start liegen." });
});

const done = (message?: string): ActionResult => { revalidatePath("/ziele"); revalidatePath("/uebersicht"); return { ok: true, message }; };

export async function saveGoal(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(goalSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, visibility, milestones, description, unit, ...rest } = p.data;
  const row = { ...rest, description: description || null, unit: unit || null };
  if (id) {
    const { error } = await ctx.supabase.from("goals").update(row).eq("id", id);
    return error ? dbError(error) : done("Ziel gespeichert.");
  }
  const { data, error } = await ctx.supabase.from("goals").insert({ ...row, current_value: rest.start_value, ...ownership(ctx, visibility) }).select("id").single();
  if (error) return dbError(error);
  // Meilensteine: eine Zeile je „Titel“ oder „Titel = Wert“
  const ms = (milestones ?? "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 20).map((l, i) => {
    const m = l.match(/^(.*?)\s*[=:]\s*(-?[\d.,]+)\s*$/);
    const value = m ? parseDecimal(m[2]) : null;
    return { goal_id: data.id, title: (m ? m[1] : l).slice(0, 120) || l.slice(0, 120), target_value: Number.isFinite(value) ? value : null, position: i };
  });
  if (ms.length) {
    const { error: e2 } = await ctx.supabase.from("milestones").insert(ms);
    if (e2) return dbError(e2);
  }
  return done("Ziel angelegt.");
}

export async function deleteGoal(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("goals").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Ziel gelöscht.");
}

export async function setGoalStatus(id: string, status: "active" | "achieved" | "paused" | "abandoned"): Promise<ActionResult> {
  const s = z.enum(["active", "achieved", "paused", "abandoned"]).safeParse(status);
  if (!s.success) return { ok: false, error: "Ungültiger Status" };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("goals").update({ status: s.data }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(s.data === "achieved" ? "Glückwunsch – Ziel erreicht!" : "Status geändert.");
}

/** Neuer Stand; der Trigger schreibt current_value fort und hakt Meilensteine ab. */
export async function addGoalUpdate(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ goal_id: zUuid, value: dec("Neuer Stand fehlt."), note: z.string().trim().max(500).optional() }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { data: before } = await ctx.supabase.from("goals").select("status").eq("id", p.data.goal_id).single();
  const { error } = await ctx.supabase.from("goal_updates").insert({ goal_id: p.data.goal_id, user_id: ctx.user.id, value: p.data.value, note: p.data.note || null });
  if (error) return dbError(error);
  const { data: after } = await ctx.supabase.from("goals").select("status").eq("id", p.data.goal_id).single();
  return done(before?.status !== "achieved" && after?.status === "achieved" ? "Glückwunsch – Ziel erreicht! 🎉" : "Fortschritt gespeichert.");
}

export async function addMilestone(goalId: string, title: string, value: string): Promise<ActionResult> {
  const t = z.string().trim().min(1, "Titel fehlt.").max(120).safeParse(title);
  if (!t.success) return { ok: false, error: t.error.issues[0].message };
  const v = zDecimalOptional.safeParse(value);
  if (!v.success) return { ok: false, error: "Ungültiger Wert" };
  const ctx = await getAppContext();
  const { count } = await ctx.supabase.from("milestones").select("id", { count: "exact", head: true }).eq("goal_id", zUuid.parse(goalId));
  const { error } = await ctx.supabase.from("milestones").insert({ goal_id: goalId, title: t.data, target_value: v.data, position: count ?? 0 });
  return error ? dbError(error) : done("Meilenstein hinzugefügt.");
}

export async function toggleMilestone(id: string, reached: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("milestones").update({ reached_at: reached ? new Date().toISOString() : null }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

export async function deleteMilestone(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("milestones").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

