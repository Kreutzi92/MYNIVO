import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { loadCalendar } from "@/lib/server/calendar";
import { addDays, ageOn, todayIn } from "@/lib/dates";
import { zonedToUtc } from "@/lib/tz";
import { PageHeader } from "@/components/shell/page-header";
import { ChildDetail } from "./client";

export const metadata = { title: "Kinderprofil" };

export default async function ChildPage({ params }: PageProps<"/familie/kind/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getAppContext();
  const sb = ctx.supabase;
  const { data: child } = await sb.from("children").select("*").eq("id", id).maybeSingle();
  if (!child) notFound();
  const tz = ctx.settings.timezone;
  const today = todayIn(tz);
  const [{ data: timetable }, { data: wishes }, { data: ledger }, members, cal] = await Promise.all([
    sb.from("child_timetable").select("id, weekday, starts, ends, subject, room").eq("child_id", id).order("weekday").order("starts"),
    sb.from("child_wishlist").select("id, title, price_cents, link, occasion, reserved_by, fulfilled, created_at").eq("child_id", id).order("fulfilled").order("created_at", { ascending: false }),
    sb.from("child_ledger").select("id, kind, amount_cents, points, reason, created_by, created_at").eq("child_id", id).order("created_at", { ascending: false }).limit(200),
    sb.rpc("household_directory", { p_household: child.household_id }).then((r) => r.data ?? []),
    loadCalendar({ ...ctx, scope: "family", householdId: child.household_id }, zonedToUtc(today, "00:00", tz), zonedToUtc(addDays(today, 31), "00:00", tz)),
  ]);
  const names = Object.fromEntries(members.map((m) => [m.user_id, m.display_name ?? "Mitglied"]));
  return (
    <div>
      <Link href="/familie" className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ChevronLeft className="size-4" /> Familie</Link>
      <PageHeader title={child.first_name} subtitle={child.birthday ? `${ageOn(child.birthday, today)} Jahre` : undefined} />
      <ChildDetail
        child={{ ...child, allowance_cents: child.allowance_cents === null ? null : Number(child.allowance_cents) }}
        today={today}
        tz={tz}
        meId={ctx.user.id}
        names={names}
        timetable={(timetable ?? []).map((t) => ({ ...t, starts: t.starts.slice(0, 5), ends: t.ends.slice(0, 5) }))}
        wishes={(wishes ?? []).map((w) => ({ ...w, price_cents: w.price_cents === null ? null : Number(w.price_cents) }))}
        ledger={(ledger ?? []).map((l) => ({ ...l, kind: l.kind as "allowance" | "reward" | "spend" | "savings", amount_cents: Number(l.amount_cents) }))}
        events={cal.events.filter((e) => e.child_id === id).slice(0, 12).map((e) => ({ key: e.key, title: e.title, start: e.start, all_day: e.all_day, date: e.date, location: e.location }))}
      />
    </div>
  );
}
