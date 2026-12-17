"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDate, zUuid } from "@/lib/validation";
import { addDays, todayIn } from "@/lib/dates";

const habitSchema = z.object({
  id: zUuid.optional(),
  name: z.string().trim().min(1, "Wie heißt die Gewohnheit?").max(80),
  icon: z.string().trim().max(30).default("check"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6366F1"),
  frequency: z.enum(["daily", "weekly", "monthly"]),
  target_per_period: z.coerce.number().int("Ganze Zahl").min(1, "Mindestens 1").max(100),
  visibility: z.enum(["household", "members", "private"]).optional(),
});

const done = (message?: string): ActionResult => { revalidatePath("/gewohnheiten"); revalidatePath("/uebersicht"); return { ok: true, message }; };

export async function saveHabit(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(habitSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, visibility, ...row } = p.data;
  const { error } = id
    ? await ctx.supabase.from("habits").update(row).eq("id", id)
    : await ctx.supabase.from("habits").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Gewohnheit gespeichert.");
}

export async function archiveHabit(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("habits").update({ archived }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(archived ? "Archiviert – die Historie bleibt erhalten." : "Wieder aktiv.");
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("habits").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Gewohnheit gelöscht.");
}

/**
 * Zählung für einen Tag setzen (eigene Einträge; idempotent über Unique-Key).
 * count 0 entfernt den Eintrag. Nur heute und die letzten 7 Tage – Nachtragen ja, Zukunft nein.
 */
export async function setHabitCount(habitId: string, date: string, count: number): Promise<ActionResult> {
  const p = z.object({ habitId: zUuid, date: zDate, count: z.number().int().min(0).max(100) }).safeParse({ habitId, date, count });
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const ctx = await getAppContext();
  const today = todayIn(ctx.settings.timezone);
  if (p.data.date > today || p.data.date < addDays(today, -7)) return { ok: false, error: "Nur die letzten 7 Tage können nachgetragen werden." };
  const { error } = p.data.count === 0
    ? await ctx.supabase.from("habit_entries").delete().eq("habit_id", p.data.habitId).eq("user_id", ctx.user.id).eq("entry_date", p.data.date)
    : await ctx.supabase.from("habit_entries").upsert({ habit_id: p.data.habitId, user_id: ctx.user.id, entry_date: p.data.date, count: p.data.count }, { onConflict: "habit_id,user_id,entry_date" });
  return error ? dbError(error) : done();
}

