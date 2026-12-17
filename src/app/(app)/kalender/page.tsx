import { getAppContext } from "@/lib/server/context";
import { loadCalendar } from "@/lib/server/calendar";
import { addDays, daysInMonth, todayIn } from "@/lib/dates";
import { zonedToUtc } from "@/lib/tz";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { CalendarView, type View } from "./calendar-view";

export const metadata = { title: "Kalender" };

const VIEWS: Record<string, View> = { monat: "month", woche: "week", tag: "day", liste: "agenda" };

function range(view: View, date: string, weekStart: number) {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  const startOfWeek = (d: string) => addDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() - weekStart + 7) % 7));
  switch (view) {
    case "day": return { start: date, days: 1 };
    case "week": return { start: addDays(date, -((dow - weekStart + 7) % 7)), days: 7 };
    case "agenda": return { start: date, days: 30 };
    case "month": {
      const first = `${date.slice(0, 7)}-01`;
      const [y, m] = date.split("-").map(Number);
      const last = `${date.slice(0, 7)}-${String(daysInMonth(y, m - 1)).padStart(2, "0")}`;
      const s = startOfWeek(first);
      const e = addDays(startOfWeek(last), 6);
      return { start: s, days: Math.round((Date.parse(e) - Date.parse(s)) / 86400000) + 1 };
    }
  }
}

export default async function CalendarPage({ searchParams }: PageProps<"/kalender">) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const tz = ctx.settings.timezone;
  const today = todayIn(tz);
  const view = VIEWS[String(sp.ansicht)] ?? "week";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(String(sp.datum)) ? String(sp.datum) : today;
  const includeMine = sp.privat !== "0";
  const r = range(view, date, ctx.settings.week_start);
  const from = zonedToUtc(r.start, "00:00", tz);
  const to = zonedToUtc(addDays(r.start, r.days), "00:00", tz);
  // Für die Suche nach gemeinsamer freier Zeit immer die nächsten 7 Tage laden
  const data = await loadCalendar(ctx, from, to, { includeMine });

  return (
    <div>
      <PageHeader title="Kalender" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <CalendarView
        view={view} date={date} today={today} rangeStart={r.start} days={r.days} tz={tz} weekStart={ctx.settings.week_start}
        scope={ctx.scope} includeMine={includeMine} meId={ctx.user.id} hasHousehold={!!ctx.householdId} {...data}
      />
    </div>
  );
}
