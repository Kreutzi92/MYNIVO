"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { addDays, daysInMonth, todayIn } from "@/lib/dates";
import { zonedToUtc } from "@/lib/tz";
import { useCalendar } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { LoadError } from "@/components/shell/load-error";
import { CalendarView, type View } from "./calendar-view";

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

function CalendarInner() {
  const p = useDataParams();
  const sp = useSearchParams();
  const tz = p.timezone;
  const today = todayIn(tz);
  const view = VIEWS[String(sp.get("ansicht"))] ?? "week";
  const datum = sp.get("datum") ?? "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(datum) ? datum : today;
  const includeMine = sp.get("privat") !== "0";
  const r = range(view, date, p.weekStart);
  const from = zonedToUtc(r.start, "00:00", tz).toISOString();
  const to = zonedToUtc(addDays(r.start, r.days), "00:00", tz).toISOString();
  const { data, isError } = useCalendar(from, to, includeMine);

  return (
    <div>
      <PageHeader title="Kalender" subtitle={<ScopeBadge scope={p.scope} householdName={p.householdName} />} />
      {!data ? (isError ? <LoadError /> : <PageSkeleton header={false} />) : (
        <CalendarView
          view={view} date={date} today={today} rangeStart={r.start} days={r.days} tz={tz} weekStart={p.weekStart}
          scope={p.scope} includeMine={includeMine} meId={p.userId} hasHousehold={!!p.householdId} {...data}
        />
      )}
    </div>
  );
}

/** Kalender – rendert aus dem lokalen Bestand; Wechsel von Ansicht/Datum ohne Server-Rundreise. */
export function CalendarPage() {
  return <Suspense fallback={<PageSkeleton />}><CalendarInner /></Suspense>;
}
