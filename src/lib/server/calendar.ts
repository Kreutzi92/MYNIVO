import "server-only";
import type { AppContext } from "./context";
import { expandAll } from "@/lib/calendar/recurrence";
import { holidays } from "@/lib/calendar/holidays";

export type CalEvent = {
  key: string; id: string; title: string; start: string; end: string; all_day: boolean; date: string;
  calendar_id: string; color: string; category: string; location: string | null; description: string | null;
  recurring: boolean; rrule: string | null; editable: boolean; attendee_ids: string[]; child_id: string | null;
  reminder: number | null; show_busy: boolean; owner_id: string; series_start: string; series_end: string;
};
export type BusySlot = { key: string; user_id: string; start: string; end: string; all_day: boolean };

/**
 * Lädt Kalender und Termine des Bereichs für einen Zeitraum, inkl. Serienauflösung.
 * Bereich „Mein Bereich“: nur private Kalender. „Unsere Familie“: Haushaltskalender
 * + (optional) eigene private Termine + reine Belegt-Zeiten anderer Mitglieder.
 */
export async function loadCalendar(ctx: AppContext, from: Date, to: Date, opts: { includeMine?: boolean } = {}) {
  const sb = ctx.supabase;
  const family = ctx.scope === "family" && ctx.householdId;
  const { data: allCals } = await sb.from("calendars").select("id, name, color, household_id, owner_id, is_default, visibility").order("is_default", { ascending: false }).order("name");
  const mine = (allCals ?? []).filter((c) => c.household_id === null && c.owner_id === ctx.user.id);
  const shared = family ? (allCals ?? []).filter((c) => c.household_id === ctx.householdId) : [];
  const calendars = family ? [...shared, ...(opts.includeMine ? mine : [])] : mine;
  const ids = calendars.map((c) => c.id);
  const byId = new Map(calendars.map((c) => [c.id, c]));
  const canWriteShared = ctx.level >= 2;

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
      editable: cal.household_id ? canWriteShared : cal.owner_id === ctx.user.id,
      attendee_ids: o.event.attendee_ids ?? [], child_id: o.event.child_id, reminder: o.event.reminder_minutes?.[0] ?? null,
      show_busy: !!o.event.show_busy_in_household, owner_id: o.event.owner_id,
      series_start: o.event.starts_at, series_end: o.event.ends_at,
    };
  });

  let busy: BusySlot[] = [];
  if (family) {
    const { data } = await sb.rpc("household_busy_slots", { p_household: ctx.householdId!, p_from: from.toISOString(), p_to: to.toISOString() });
    busy = expandAll((data ?? []).map((b) => ({ id: b.event_id, starts_at: b.starts_at, ends_at: b.ends_at, all_day: b.all_day, rrule: b.rrule, exdates: b.exdates, user_id: b.user_id })), from, to)
      .map((o) => ({ key: o.key, user_id: o.event.user_id, start: o.start.toISOString(), end: o.end.toISOString(), all_day: o.event.all_day }));
  }

  const years = new Set([from.getUTCFullYear(), to.getUTCFullYear()]);
  const hol = [...years].flatMap((y) => holidays(y, ctx.settings.federal_state ?? "NW"));

  const [members, children] = family
    ? await Promise.all([
        sb.rpc("household_directory", { p_household: ctx.householdId! }).then((r) => r.data ?? []),
        sb.from("children").select("id, first_name, color").eq("household_id", ctx.householdId!).then((r) => r.data ?? []),
      ])
    : [[], []];

  return {
    calendars: calendars.map((c) => ({ id: c.id, name: c.name, color: c.color, shared: !!c.household_id, writable: c.household_id ? canWriteShared : true, is_default: c.is_default })),
    events: list,
    busy,
    holidays: hol,
    members: members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color })),
    children,
  };
}
