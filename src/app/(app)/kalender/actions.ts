"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zBool, zDate, zDateOptional, zOptText, zText, zUuid } from "@/lib/validation";
import { buildRRule } from "@/lib/calendar/recurrence";
import { parseIcs } from "@/lib/calendar/ics";
import { zonedToUtc } from "@/lib/tz";
import { addDays } from "@/lib/dates";

const done = (message?: string): ActionResult => {
  revalidatePath("/kalender", "layout");
  revalidatePath("/uebersicht");
  return { ok: true, message };
};
const optUuid = zUuid.optional().or(z.literal("").transform(() => undefined));
const time = z.string().regex(/^\d{2}:\d{2}$/, "Uhrzeit ungültig").optional().or(z.literal("").transform(() => undefined));

const eventSchema = z.object({
  id: optUuid,
  calendar_id: zUuid,
  title: zText(200, "Titel"),
  category: z.enum(["appointment", "doctor", "kids", "work", "shift", "vacation", "birthday", "family", "couple", "other"]),
  all_day: zBool,
  start_date: zDate,
  start_time: time,
  end_date: zDate,
  end_time: time,
  location: zOptText(200),
  description: zOptText(4000),
  repeat: z.enum(["none", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("none"),
  interval: z.coerce.number().int().min(1).max(99).default(1),
  byday: z.array(z.coerce.number().int().min(0).max(6)).default([]),
  until: zDateOptional,
  reminder: z.coerce.number().int().min(0).max(40320).optional(),
  attendee_ids: z.array(zUuid).max(30).default([]),
  child_id: optUuid,
  show_busy: zBool,
}).superRefine((d, c) => {
  if (!d.all_day && (!d.start_time || !d.end_time)) c.addIssue({ code: "custom", path: ["start_time"], message: "Bitte Uhrzeiten angeben." });
  const s = `${d.start_date}T${d.all_day ? "00:00" : d.start_time}`;
  const e = `${d.end_date}T${d.all_day ? "00:00" : d.end_time}`;
  if (e < s) c.addIssue({ code: "custom", path: ["end_date"], message: "Das Ende liegt vor dem Beginn." });
  if (d.until && d.until < d.start_date) c.addIssue({ code: "custom", path: ["until"], message: "Ende der Wiederholung liegt vor dem Beginn." });
});

function formWithArrays(fd: FormData) {
  const o = formToObject(fd) as Record<string, unknown>;
  o.byday = fd.getAll("byday");
  o.attendee_ids = fd.getAll("attendee_ids");
  return o;
}

export async function saveEvent(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(eventSchema, formWithArrays(fd));
  if (!p.ok) return p;
  const d = p.data;
  const ctx = await getAppContext();
  const tz = ctx.settings.timezone;
  const { data: cal, error: ce } = await ctx.supabase.from("calendars").select("id, household_id").eq("id", d.calendar_id).single();
  if (ce || !cal) return dbError(ce);

  const starts = d.all_day ? zonedToUtc(d.start_date, "00:00", tz) : zonedToUtc(d.start_date, d.start_time!, tz);
  // Ganztägig: Ende exklusiv am Folgetag 00:00 lokal
  const ends = d.all_day ? zonedToUtc(addDays(d.end_date, 1), "00:00", tz) : zonedToUtc(d.end_date, d.end_time!, tz);
  const rrule = d.repeat === "none" ? null : buildRRule({
    freq: d.repeat, interval: d.interval, until: d.until ?? null,
    byday: d.repeat === "WEEKLY" ? (d.byday.length ? d.byday : [new Date(`${d.start_date}T12:00:00Z`).getUTCDay()]) : null,
  });
  const row = {
    calendar_id: cal.id, title: d.title, category: d.category, all_day: d.all_day,
    starts_at: starts.toISOString(), ends_at: ends.toISOString(), location: d.location ?? null, description: d.description ?? null,
    rrule, reminder_minutes: d.reminder ? [d.reminder] : [],
    // Teilnehmende und Kinder nur bei Haushaltskalendern
    attendee_ids: cal.household_id ? d.attendee_ids : [],
    child_id: cal.household_id ? (d.child_id ?? null) : null,
    // „Beschäftigt“ nur für private Kalender: Haushalt sieht ausschließlich Zeitfenster
    show_busy_in_household: !cal.household_id && d.show_busy && ctx.householdId ? ctx.householdId : null,
  };
  const { error } = d.id
    ? await ctx.supabase.from("events").update(row).eq("id", d.id)
    : await ctx.supabase.from("events").insert({ ...row, owner_id: ctx.user.id });
  return error ? dbError(error) : done("Termin gespeichert.");
}

/** Löschen: ganze Serie oder nur ein Vorkommen (als Ausnahme). */
export async function deleteEvent(id: string, occurrenceDate?: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const eid = zUuid.parse(id);
  if (occurrenceDate) {
    const day = zDate.parse(occurrenceDate);
    const { data: ev, error } = await ctx.supabase.from("events").select("exdates").eq("id", eid).single();
    if (error) return dbError(error);
    const { error: e2 } = await ctx.supabase.from("events").update({ exdates: [...new Set([...(ev.exdates ?? []), day])] }).eq("id", eid);
    return e2 ? dbError(e2) : done("Termin an diesem Tag entfernt.");
  }
  const { error } = await ctx.supabase.from("events").delete().eq("id", eid);
  return error ? dbError(error) : done("Termin gelöscht.");
}

/** Verschieben per Drag & Drop (einfacher Termin, gleiche Dauer). */
export async function moveEvent(id: string, newStartIso: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const start = new Date(z.string().datetime().parse(newStartIso));
  const { data: ev, error } = await ctx.supabase.from("events").select("starts_at, ends_at, rrule").eq("id", zUuid.parse(id)).single();
  if (error) return dbError(error);
  if (ev.rrule) return { ok: false, error: "Serientermine bitte über „Bearbeiten“ verschieben." };
  const dur = new Date(ev.ends_at).getTime() - new Date(ev.starts_at).getTime();
  const { error: e2 } = await ctx.supabase.from("events").update({ starts_at: start.toISOString(), ends_at: new Date(start.getTime() + dur).toISOString() }).eq("id", id);
  return e2 ? dbError(e2) : done("Termin verschoben.");
}

const calendarSchema = z.object({
  id: optUuid,
  name: zText(60, "Name"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveCalendar(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(calendarSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, visibility, ...row } = p.data;
  const { error } = id
    ? await ctx.supabase.from("calendars").update(row).eq("id", id)
    : await ctx.supabase.from("calendars").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Kalender gespeichert.");
}

export async function deleteCalendar(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("calendars").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Kalender gelöscht.");
}

/** ICS-Import in einen Kalender; erneuter Import aktualisiert statt zu duplizieren (UID). */
export async function importIcs(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const ctx = await getAppContext();
  const cal = zUuid.safeParse(fd.get("calendar_id"));
  const file = fd.get("file");
  if (!cal.success || !(file instanceof File)) return { ok: false, error: "Bitte Kalender und Datei wählen." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "Die Datei ist zu groß (max. 5 MB)." };
  const events = parseIcs(await file.text());
  if (!events.length) return { ok: false, error: "Keine Termine in der Datei gefunden." };
  const tz = ctx.settings.timezone;
  const rows = events.map((e) => ({
    calendar_id: cal.data, owner_id: ctx.user.id, title: e.title.slice(0, 200) || "Termin", description: e.description?.slice(0, 4000) ?? null,
    location: e.location?.slice(0, 200) ?? null,
    // Ganztägig: lokale Mitternacht, Ende exklusiv am Folgetag (wie in der App)
    starts_at: e.all_day ? zonedToUtc(e.starts_at.slice(0, 10), "00:00", tz).toISOString() : e.starts_at,
    ends_at: e.all_day ? zonedToUtc(addDays(e.ends_at.slice(0, 10), 1), "00:00", tz).toISOString() : (e.ends_at < e.starts_at ? e.starts_at : e.ends_at),
    all_day: e.all_day, rrule: e.rrule && /^(FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY))(;[A-Z]+=[A-Z0-9,+-]+)*$/.test(e.rrule) ? e.rrule : null,
    ics_uid: e.uid.slice(0, 255),
  }));
  let imported = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const { error, count } = await ctx.supabase.from("events").upsert(rows.slice(i, i + 200), { onConflict: "calendar_id,ics_uid", count: "exact" });
    if (error) return dbError(error);
    imported += count ?? 0;
  }
  return done(`${imported} Termine importiert.`);
}
