import { getAppContext, scopeFilter } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { TaskBoard } from "./task-board";

export const metadata = { title: "Aufgaben" };

const SELECT = "id, title, description, priority, status, due_at, assignee_id, rrule, project, chore_id, owner_id, household_id, completed_at, completed_by, subtasks(id, title, done, position), task_comments(id, body, author_id, created_at)";

export default async function TasksPage() {
  const ctx = await getAppContext();
  const recent = recentCutoff();
  const [{ data: tasks }, { data: assigned }, members] = await Promise.all([
    scopeFilter(ctx.supabase.from("tasks").select(SELECT), ctx).or(`status.neq.done,completed_at.gte.${recent}`).order("due_at", { ascending: true, nullsFirst: false }).limit(500),
    // Im privaten Bereich zusätzlich: Haushaltsaufgaben, die mir zugewiesen sind
    ctx.scope === "me" ? ctx.supabase.from("tasks").select(SELECT).eq("assignee_id", ctx.user.id).not("household_id", "is", null).neq("status", "done").limit(100) : Promise.resolve({ data: [] }),
    ctx.householdId ? ctx.supabase.rpc("household_directory", { p_household: ctx.householdId }).then((r) => r.data ?? []) : Promise.resolve([]),
  ]);
  return (
    <TaskBoard
      tasks={tasks ?? []}
      assignedFromHousehold={assigned ?? []}
      members={members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color }))}
      meId={ctx.user.id}
      scope={ctx.scope}
      householdId={ctx.householdId}
      today={todayIn(ctx.settings.timezone)}
      tz={ctx.settings.timezone}
    />
  );
}

/** Grenze für „kürzlich erledigt“ (außerhalb des Renderns berechnet). */
function recentCutoff() {
  return new Date(Date.now() - 14 * 86400000).toISOString();
}
