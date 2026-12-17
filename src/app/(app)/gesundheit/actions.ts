"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDate, zDecimalOptional, zUuid } from "@/lib/validation";
import { todayIn } from "@/lib/dates";

/** Gesundheitsdaten sind immer privat – unabhängig vom aktiven Bereich. */
export async function quickMood(mood: number, date?: string): Promise<ActionResult> {
  const m = z.number().int().min(1).max(5).safeParse(mood);
  if (!m.success) return { ok: false, error: "Ungültige Stimmung" };
  const ctx = await getAppContext();
  const entry_date = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayIn(ctx.settings.timezone);
  const { error } = await ctx.supabase.from("mood_entries")
    .upsert({ owner_id: ctx.user.id, entry_date, mood: m.data }, { onConflict: "owner_id,entry_date" });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

const scale = z.coerce.number().int().min(1).max(5).optional().or(z.literal("").transform(() => undefined));
export async function saveCheckin(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    entry_date: zDate, mood: z.coerce.number().int().min(1, "Wie fühlst du dich?").max(5),
    sleep_quality: scale, stress: scale, energy: scale,
    thoughts: z.string().trim().max(2000).optional(),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("mood_entries").upsert({
    owner_id: ctx.user.id, entry_date: p.data.entry_date, mood: p.data.mood,
    sleep_quality: p.data.sleep_quality ?? null, stress: p.data.stress ?? null, energy: p.data.energy ?? null,
    thoughts: p.data.thoughts || null,
  }, { onConflict: "owner_id,entry_date" });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Check-in gespeichert." };
}

const METRICS = ["height_cm", "weight_kg", "body_fat_pct", "blood_pressure", "resting_hr", "steps", "sleep_hours", "sleep_quality", "water_ml", "stress", "energy", "activity_min", "symptom", "sick_day"] as const;
const num = zDecimalOptional;

export async function addHealthEntry(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    metric: z.enum(METRICS), recorded_on: zDate, value: num, value2: num,
    activity_type: z.string().trim().max(60).optional(), note: z.string().trim().max(1000).optional(),
  }).superRefine((d, c) => {
    if (!["symptom", "sick_day"].includes(d.metric) && d.value === null) c.addIssue({ code: "custom", path: ["value"], message: "Bitte gib einen Wert ein." });
    if (d.metric === "blood_pressure" && d.value2 === null) c.addIssue({ code: "custom", path: ["value2"], message: "Diastolischer Wert fehlt." });
    if (d.metric === "symptom" && !d.note) c.addIssue({ code: "custom", path: ["note"], message: "Beschreibe die Beschwerde." });
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("health_entries").insert({
    owner_id: ctx.user.id, metric: p.data.metric, recorded_on: p.data.recorded_on,
    value: p.data.value, value2: p.data.value2, activity_type: p.data.activity_type || null, note: p.data.note || null,
  });
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Gespeichert." };
}

export async function deleteHealthEntry(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("health_entries").delete().eq("id", zUuid.parse(id));
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true };
}

export async function addMedication(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const raw = formToObject(fd);
  const p = parseForm(z.object({
    name: z.string().trim().min(1, "Name fehlt.").max(120), dosage: z.string().trim().max(80).optional(),
    times: z.string().trim().optional(), note: z.string().trim().max(1000).optional(),
  }), raw);
  if (!p.ok) return p;
  const times = (p.data.times ?? "").split(/[,\s]+/).filter((t) => /^\d{1,2}:\d{2}$/.test(t)).map((t) => t.padStart(5, "0"));
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("medications").insert({
    owner_id: ctx.user.id, name: p.data.name, dosage: p.data.dosage || null, times_of_day: times, note: p.data.note || null,
  });
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true, message: "Medikament hinzugefügt." };
}

export async function logMedication(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("medication_logs").insert({ medication_id: zUuid.parse(id), owner_id: ctx.user.id });
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true, message: "Einnahme vermerkt." };
}

export async function toggleMedication(id: string, active: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("medications").update({ active }).eq("id", zUuid.parse(id));
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true };
}

export async function deleteMedication(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("medications").delete().eq("id", zUuid.parse(id));
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true, message: "Medikament gelöscht." };
}

/** Letzte Einnahme rückgängig machen (Fehlklick). */
export async function undoMedicationLog(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("medication_logs").delete().eq("id", zUuid.parse(id));
  if (error) return dbError(error);
  revalidatePath("/gesundheit");
  return { ok: true, message: "Einnahme entfernt." };
}

export async function deleteMood(date: string): Promise<ActionResult> {
  const d = zDate.safeParse(date);
  if (!d.success) return { ok: false, error: "Ungültiges Datum" };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("mood_entries").delete().eq("owner_id", ctx.user.id).eq("entry_date", d.data);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Check-in gelöscht." };
}
