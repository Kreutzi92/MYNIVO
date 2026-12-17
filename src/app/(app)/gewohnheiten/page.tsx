import { getAppContext, scopeFilter } from "@/lib/server/context";
import { addDays, todayIn } from "@/lib/dates";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { HabitsView, type Habit } from "./client";

export const metadata = { title: "Gewohnheiten" };

export default async function HabitsPage() {
  const ctx = await getAppContext();
  const today = todayIn(ctx.settings.timezone);
  const [{ data }, members] = await Promise.all([
    scopeFilter(ctx.supabase.from("habits").select("id, name, icon, color, frequency, target_per_period, archived, owner_id, household_id, created_at, habit_entries(user_id, entry_date, count)"), ctx)
      .gte("habit_entries.entry_date", addDays(today, -400)).order("archived").order("created_at"),
    ctx.householdId && ctx.scope === "family"
      ? ctx.supabase.rpc("household_directory", { p_household: ctx.householdId }).then((r) => r.data ?? [])
      : Promise.resolve([]),
  ]);
  return (
    <div>
      <PageHeader title="Gewohnheiten" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <HabitsView
        habits={(data ?? []) as Habit[]}
        today={today}
        weekStart={ctx.settings.week_start}
        meId={ctx.user.id}
        scope={ctx.scope}
        canWrite={ctx.scope === "me" || ctx.level >= 1}
        members={members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color }))}
      />
    </div>
  );
}
