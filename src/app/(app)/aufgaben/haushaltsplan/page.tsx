import { redirect } from "next/navigation";
import { Trophy, Sparkles } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Avatar } from "@/components/shell/avatar";
import { ChoreDialog, ChoreList } from "./client";

export const metadata = { title: "Haushaltsplan" };

export default async function ChoresPage() {
  const ctx = await getAppContext();
  if (ctx.scope !== "family" || !ctx.householdId) redirect("/aufgaben");
  const hh = ctx.householdId;
  const today = todayIn(ctx.settings.timezone);

  const { data: chores } = await ctx.supabase.from("household_chores").select("*").eq("household_id", hh).eq("active", true).order("next_due");
  // Fällige Hausarbeiten automatisch als Aufgabe erzeugen (einmal je Fälligkeit; rotate_chore schiebt next_due weiter)
  const due = (chores ?? []).filter((c) => c.next_due <= today);
  if (due.length) {
    const { data: openTasks } = await ctx.supabase.from("tasks").select("chore_id").in("chore_id", due.map((c) => c.id)).neq("status", "done");
    const open = new Set((openTasks ?? []).map((t) => t.chore_id));
    for (const c of due) if (!open.has(c.id)) await ctx.supabase.rpc("rotate_chore", { p_chore: c.id });
  }
  const monthStart = `${today.slice(0, 7)}-01`;
  const [{ data: fresh }, { data: doneTasks }, { data: dir }, { data: openChoreTasks }] = await Promise.all([
    ctx.supabase.from("household_chores").select("*").eq("household_id", hh).eq("active", true).order("next_due"),
    ctx.supabase.from("tasks").select("chore_id, completed_by").eq("household_id", hh).eq("status", "done").not("chore_id", "is", null).gte("completed_at", monthStart),
    ctx.supabase.rpc("household_directory", { p_household: hh }),
    ctx.supabase.from("tasks").select("chore_id, assignee_id, due_at").eq("household_id", hh).neq("status", "done").not("chore_id", "is", null),
  ]);
  const members = (dir ?? []).map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color, role: m.role }));
  const pts = new Map((fresh ?? []).map((c) => [c.id, c.points]));
  const score = new Map<string, number>();
  for (const t of doneTasks ?? []) if (t.completed_by) score.set(t.completed_by, (score.get(t.completed_by) ?? 0) + (pts.get(t.chore_id!) ?? 1));
  const board = members.map((m) => ({ ...m, points: score.get(m.id) ?? 0 })).sort((a, b) => b.points - a.points);
  const current = new Map((openChoreTasks ?? []).map((t) => [t.chore_id!, t.assignee_id]));

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-muted">Fällige Hausarbeiten werden automatisch als Aufgabe erstellt und reihum verteilt.</p>
          {ctx.level >= 3 && <ChoreDialog members={members} today={today} />}
        </div>
        {!fresh?.length ? (
          <Card><EmptyState icon={Sparkles} title="Noch kein Haushaltsplan" text="Müll, Bad, Wäsche … einmal anlegen – MYNIVO verteilt die Aufgaben fair im Wechsel." /></Card>
        ) : (
          <ChoreList chores={fresh} members={members} current={Object.fromEntries(current)} canEdit={ctx.level >= 3} today={today} />
        )}
      </div>
      <Card className="h-fit">
        <CardHeader><CardTitle className="flex items-center gap-2"><Trophy className="size-4 text-warning" /> Punkte diesen Monat</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {board.map((m, i) => (
            <div key={m.id} className="flex items-center gap-3 text-[14px]">
              <span className="w-4 text-[12px] text-muted num">{i + 1}.</span>
              <Avatar name={m.name} color={m.color ?? undefined} size={28} />
              <span className="flex-1 truncate">{m.name}</span>
              <span className="font-semibold num">{m.points}</span>
            </div>
          ))}
          <p className="pt-2 text-[11px] text-muted">Punkte gibt es für erledigte Aufgaben aus dem Haushaltsplan. Es geht um Fairness, nicht um Wettbewerb.</p>
        </CardContent>
      </Card>
    </div>
  );
}
