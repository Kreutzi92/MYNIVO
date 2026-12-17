import { getAppContext, scopeFilter } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { GoalsView, type Goal } from "./client";

export const metadata = { title: "Ziele" };

export default async function GoalsPage() {
  const ctx = await getAppContext();
  const { data } = await scopeFilter(
    ctx.supabase.from("goals").select("id, title, description, category, unit, start_value, current_value, target_value, start_date, target_date, status, owner_id, visibility, milestones(id, title, target_value, reached_at, position), goal_updates(id, value, note, recorded_at, user_id)"),
    ctx,
  ).order("created_at", { ascending: false });
  const goals: Goal[] = (data ?? []).map((g) => ({
    ...g,
    start_value: Number(g.start_value), current_value: Number(g.current_value), target_value: Number(g.target_value),
    milestones: [...(g.milestones ?? [])].sort((a, b) => a.position - b.position).map((m) => ({ ...m, target_value: m.target_value === null ? null : Number(m.target_value) })),
    goal_updates: [...(g.goal_updates ?? [])].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at)).map((u) => ({ ...u, value: Number(u.value) })),
  })) as Goal[];
  return (
    <div>
      <PageHeader title="Ziele" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <GoalsView goals={goals} today={todayIn(ctx.settings.timezone)} scope={ctx.scope} meId={ctx.user.id} canWrite={ctx.scope === "me" || ctx.level >= 2} />
    </div>
  );
}
