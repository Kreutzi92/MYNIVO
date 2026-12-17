import { familyOf, type DataParams, type DB } from "./params";
import { expandAll } from "@/lib/calendar/recurrence";
import { holidays } from "@/lib/calendar/holidays";
import { buildDeadlines, DEADLINE_CALENDAR, type DeadlineContract } from "@/lib/calendar/deadlines";
import { zonedToUtc } from "@/lib/tz";
import { addDays } from "@/lib/dates";

export type CalEvent = {
  key: string; id: string; title: string; start: string; end: string; all_day: boolean; date: string;
  calendar_id: string; color: string; category: string; location: string | null; description: string | null;
  recurring: boolean; rrule: string | null; editable: boolean; attendee_ids: string[]; child_id: string | null;
  reminder: number | null; show_busy: boolean; owner_id: string; series_start: string; series_end: string;
  /** Nur virtuelle Einträge (Fristen): wohin „Öffnen“ führt */
  link?: string;
};
export type BusySlot = { key: string; user_id: string; start: string; end: string; all_day: boolean };

/**
 * Lädt Kalender und Termine des Bereichs für einen Zeitraum, inkl. Serienauflösung.
 * Bereich „Mein Bereich“: nur private Kalender. „Unsere Familie“: Haushaltskalender
 * + (optional) eigene private Termine + reine Belegt-Zeiten anderer Mitglieder.
 */
export async function fetchCalendar(sb: DB, p: DataParams, from: Date, to: Date, opts: { includeMine?: boolean } = {}) {
  const family = familyOf(p);
  const { data: allCals } = await sb.from("calendars").select("id, name, color, household_id, owner_id, is_default, visibility").order("is_default", { ascending: false }).order("name");
  const mine = (allCals ?? []).filter((c) => c.household_id === null && c.owner_id === p.userId);
  const shared = family ? (allCals ?? []).filter((c) => c.household_id === family) : [];
  const calendars = family ? [...shared, ...(opts.includeMine ? mine : [])] : mine;
  const ids = calendars.map((c) => c.id);
  const byId = new Map(calendars.map((c) => [c.id, c]));
  const canWriteShared = p.level >= 2;

  const { data: events } = ids.length
    ? await sb.from("events").select("*").in("calendar_id", ids)
        .or(`rrule.not.is.null,and(starts_at.lt.${to.toISOString()},ends_at.gt.${from.toISOString()})`).limit(3000)
    : { data: [] };
  const occ = expandAll(events ?? [], from, to);
  const list: CalEvent[] = occ.map((o) => {
    const cal = byId.get(o.event.calendar_id)!;
    return {
      key: o.key, id: o.event.id, title: o.event.title, start: o.start.toISOString(), end: o.end.toISOString(), all_day: o.event.all_day,
      date: o.key.split(":")[1], calendar_id: cal.id, color: cal.color, category: o.event.category, location: o.event.location,
      description: o.event.description, recurring: !!o.event.rrule, rrule: o.event.rrule,
      editable: cal.household_id ? canWriteShared : cal.owner_id === p.userId,
      attendee_ids: o.event.attendee_ids ?? [], child_id: o.event.child_id, reminder: o.event.reminder_minutes?.[0] ?? null,
      show_busy: !!o.event.show_busy_in_household, owner_id: o.event.owner_id,
      series_start: o.event.starts_at, series_end: o.event.ends_at,
    };
  });

  // Fristen & Verträge: virtuell aus Fixkosten + Fahrzeugen (RLS liefert gemeinsame + eigene private)
  const fromDay = new Intl.DateTimeFormat("en-CA", { timeZone: p.timezone }).format(from);
  const toDay = new Intl.DateTimeFormat("en-CA", { timeZone: p.timezone }).format(to);
  const [{ data: recs }, { data: cars }] = await Promise.all([
    p.level >= 3 || !family
      ? sb.from("recurring_transactions").select("id, name, amount_cents, frequency, interval_count, start_date, end_date, active, contract_end, notice_months, vehicle_id")
          .eq("active", true).or("contract_end.not.is.null,vehicle_id.not.is.null")
      : Promise.resolve({ data: [] as DeadlineContract[] }),
    sb.from("vehicles").select("id, name, hu_due, service_due").eq("archived", false),
  ]);
  const deadlines = buildDeadlines((recs ?? []).map((r) => ({ ...r, amount_cents: Number(r.amount_cents) })), cars ?? [], fromDay, toDay);
  for (const d of deadlines) {
    list.push({
      key: d.key, id: d.key, title: d.title, start: zonedToUtc(d.date, "00:00", p.timezone).toISOString(), end: zonedToUtc(addDays(d.date, 1), "00:00", p.timezone).toISOString(),
      all_day: true, date: d.date, calendar_id: DEADLINE_CALENDAR.id, color: DEADLINE_CALENDAR.color, category: "other", location: null,
      description: d.description, recurring: false, rrule: null, editable: false, attendee_ids: [], child_id: null, reminder: null,
      show_busy: false, owner_id: p.userId, series_start: d.date, series_end: d.date, link: d.link,
    });
  }

  let busy: BusySlot[] = [];
  if (family) {
    const { data } = await sb.rpc("household_busy_slots", { p_household: family!, p_from: from.toISOString(), p_to: to.toISOString() });
    busy = expandAll((data ?? []).map((b) => ({ id: b.event_id, starts_at: b.starts_at, ends_at: b.ends_at, all_day: b.all_day, rrule: b.rrule, exdates: b.exdates, user_id: b.user_id })), from, to)
      .map((o) => ({ key: o.key, user_id: o.event.user_id, start: o.start.toISOString(), end: o.end.toISOString(), all_day: o.event.all_day }));
  }

  const years = new Set([from.getUTCFullYear(), to.getUTCFullYear()]);
  const hol = [...years].flatMap((y) => holidays(y, p.federalState));

  const [members, children] = family
    ? await Promise.all([
        sb.rpc("household_directory", { p_household: family! }).then((r) => r.data ?? []),
        sb.from("children").select("id, first_name, color").eq("household_id", family!).then((r) => r.data ?? []),
      ])
    : [[], []];

  return {
    calendars: [
      ...calendars.map((c) => ({ id: c.id, name: c.name, color: c.color, shared: !!c.household_id, writable: c.household_id ? canWriteShared : true, is_default: c.is_default, virtual: false })),
      ...(deadlines.length ? [{ ...DEADLINE_CALENDAR, shared: !!family, writable: false, is_default: false, virtual: true }] : []),
    ],
    events: list,
    busy,
    holidays: hol,
    members: members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color })),
    children,
  };
}
