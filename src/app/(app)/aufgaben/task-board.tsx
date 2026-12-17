"use client";
import { useEffect, useMemo, useOptimistic, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import { Check, Plus, Repeat, Loader2, Trash2, ListChecks, MessageSquare, Flag, CalendarDays, CheckCircle2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { Avatar } from "@/components/shell/avatar";
import { addDays } from "@/lib/dates";
import { zonedParts } from "@/lib/tz";
import { cn } from "@/lib/utils";
import { PrivateBadge } from "@/components/ui/private-badge";
import { addComment, addSubtask, deleteSubtask, deleteTask, quickTask, saveTask, setTaskStatus, toggleSubtask } from "./actions";

type Sub = { id: string; title: string; done: boolean; position: number };
type Comment = { id: string; body: string; author_id: string; created_at: string };
export type Task = {
  id: string; title: string; description: string | null; priority: "low" | "medium" | "high" | "urgent"; status: "open" | "in_progress" | "done";
  due_at: string | null; assignee_id: string | null; rrule: string | null; project: string | null; chore_id: string | null; owner_id: string;
  household_id: string | null; completed_at: string | null; completed_by: string | null; subtasks: Sub[]; task_comments: Comment[];
};
type Member = { id: string; name: string; color: string | null };
type Filter = "open" | "today" | "mine" | "done";

const PRIO: Record<Task["priority"], { label: string; tone: "neutral" | "info" | "warning" | "danger" }> = {
  low: { label: "Niedrig", tone: "neutral" }, medium: { label: "Normal", tone: "info" }, high: { label: "Hoch", tone: "warning" }, urgent: { label: "Dringend", tone: "danger" },
};

export function TaskBoard({ tasks, assignedFromHousehold, members, meId, scope, householdId, today, tz }: {
  tasks: Task[]; assignedFromHousehold: Task[]; members: Member[]; meId: string; scope: "me" | "family"; householdId: string | null; today: string; tz: string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  const path = usePathname();
  const [filter, setFilter] = useState<Filter>("open");
  const [quick, setQuick] = useState("");
  const [pending, start] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [optimistic, setOpt] = useOptimistic(tasks, (state: Task[], u: { id: string; status: Task["status"] }) => state.map((t) => (t.id === u.id ? { ...t, status: u.status } : t)));

  if (sp.get("neu") === "aufgabe" && !creating) { setCreating(true); }
  useEffect(() => { if (sp.get("neu") === "aufgabe") router.replace(path, { scroll: false }); }, [sp, router, path]);

  // Realtime: Änderungen im Haushalt übernehmen
  useEffect(() => {
    if (scope !== "family" || !householdId) return;
    const sb = createClient();
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeAuthed(sb, () => sb.channel(`tasks:${householdId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `household_id=eq.${householdId}` }, () => { clearTimeout(t); t = setTimeout(() => router.refresh(), 300); }));
    return () => { clearTimeout(t); stop(); };
  }, [scope, householdId, router]);

  const name = (id: string | null) => members.find((m) => m.id === id)?.name ?? "";
  const localDate = (iso: string | null) => (iso ? zonedParts(iso, tz).date : null);

  const visible = optimistic.filter((t) => {
    if (filter === "done") return t.status === "done";
    if (t.status === "done") return false;
    if (filter === "today") return !!t.due_at && localDate(t.due_at)! <= today;
    if (filter === "mine") return t.assignee_id === meId || (!t.assignee_id && t.owner_id === meId);
    return true;
  });
  const groups = useMemo(() => {
    if (filter === "done") return [{ title: "Erledigt (letzte 14 Tage)", items: visible.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? "")) }];
    const g: Record<string, Task[]> = { overdue: [], today: [], week: [], later: [], none: [] };
    for (const t of visible) {
      const d = localDate(t.due_at);
      if (!d) g.none.push(t);
      else if (d < today) g.overdue.push(t);
      else if (d === today) g.today.push(t);
      else if (d <= addDays(today, 7)) g.week.push(t);
      else g.later.push(t);
    }
    return [
      { title: "Überfällig", items: g.overdue, danger: true }, { title: "Heute", items: g.today }, { title: "Nächste 7 Tage", items: g.week },
      { title: "Später", items: g.later }, { title: "Ohne Datum", items: g.none },
    ].filter((x) => x.items.length);
  }, [visible, filter, today]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (t: Task) => start(async () => {
    const status = t.status === "done" ? "open" : "done";
    setOpt({ id: t.id, status });
    const r = await setTaskStatus(t.id, status);
    if (!r.ok) toast.error(r.error);
  });
  const all = [...optimistic, ...assignedFromHousehold];
  const open = all.find((t) => t.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label="Filter" size="sm" value={filter} onChange={setFilter} options={[
          { value: "open", label: "Offen" }, { value: "today", label: "Heute" },
          ...(scope === "family" ? [{ value: "mine" as const, label: "Meine" }] : []), { value: "done", label: "Erledigt" },
        ]} />
        <div className="flex-1" />
        <Button size="sm" onClick={() => setCreating(true)}><Plus /> Aufgabe</Button>
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!quick.trim()) return; start(async () => { const r = await quickTask(quick); if (r.ok) setQuick(""); else toast.error(r.error); }); }}>
        <label htmlFor="quick-task" className="sr-only">Schnell eine Aufgabe erfassen</label>
        <Input id="quick-task" value={quick} onChange={(e) => setQuick(e.target.value)} placeholder="Neue Aufgabe … (z. B. „Müll rausbringen morgen“, „!“ = wichtig)" maxLength={200} />
        <Button type="submit" size="icon" disabled={pending || !quick.trim()} aria-label="Hinzufügen">{pending ? <Loader2 className="animate-spin" /> : <Plus />}</Button>
      </form>

      {scope === "me" && assignedFromHousehold.length > 0 && (
        <section>
          <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-muted">Aus dem Haushalt an dich</h3>
          <Card className="divide-y divide-line">{assignedFromHousehold.map((t) => <TaskRow key={t.id} t={t} tz={tz} today={today} name={name} onToggle={() => toggle(t)} onOpen={() => setOpenId(t.id)} />)}</Card>
        </section>
      )}

      {groups.length === 0 ? (
        <Card><EmptyState icon={CheckCircle2} title={filter === "done" ? "Noch nichts erledigt" : "Alles erledigt"} text={filter === "done" ? "Erledigte Aufgaben der letzten 14 Tage erscheinen hier." : "Keine offenen Aufgaben in dieser Ansicht."} /></Card>
      ) : groups.map((g) => (
        <section key={g.title}>
          <h3 className={cn("mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide", "danger" in g && g.danger ? "text-danger" : "text-muted")}>{g.title} · {g.items.length}</h3>
          <Card className="divide-y divide-line">{g.items.map((t) => <TaskRow key={t.id} priv={scope === "family" && !t.household_id} t={t} tz={tz} today={today} name={name} onToggle={() => toggle(t)} onOpen={() => setOpenId(t.id)} />)}</Card>
        </section>
      ))}

      {open && <TaskDetail t={open} members={members} meId={meId} tz={tz} onClose={() => setOpenId(null)} />}
      {creating && (
        <ControlledFormDialog title="Neue Aufgabe" action={saveTask} onClose={() => setCreating(false)}>
          {(s) => <TaskFields s={s} members={members} scope={scope} tz={tz} />}
        </ControlledFormDialog>
      )}
    </div>
  );
}

function TaskRow({ t, tz, today, name, onToggle, onOpen, priv }: { priv?: boolean; t: Task; tz: string; today: string; name: (id: string | null) => string; onToggle: () => void; onOpen: () => void }) {
  const done = t.status === "done";
  const d = t.due_at ? zonedParts(t.due_at, tz) : null;
  const subDone = t.subtasks.filter((s) => s.done).length;
  return (
    <div className="flex items-center gap-3 px-3 py-2.5">
      <button type="button" onClick={onToggle} aria-pressed={done} aria-label={done ? `${t.title} wieder öffnen` : `${t.title} erledigen`}
        className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2 transition", done ? "border-success bg-success text-white" : t.priority === "urgent" ? "border-danger" : t.priority === "high" ? "border-warning" : "border-line hover:border-primary")}>
        {done && <Check className="size-3.5" strokeWidth={3} />}
      </button>
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className={cn("flex items-center gap-1.5 truncate text-[15px]", done && "text-muted line-through")}>{priv && <PrivateBadge />}<span className="truncate">{t.title}</span></span>
        <span className="flex flex-wrap items-center gap-x-2.5 text-[12px] text-muted">
          {d && <span className={cn("inline-flex items-center gap-1 num", !done && d.date < today && "text-danger")}><CalendarDays className="size-3" />{d.date === today ? "Heute" : new Date(`${d.date}T12:00:00Z`).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "UTC" })}{d.time !== "23:59" ? ` ${d.time}` : ""}</span>}
          {(t.priority === "high" || t.priority === "urgent") && <span className={cn("inline-flex items-center gap-1", t.priority === "urgent" ? "text-danger" : "text-warning")}><Flag className="size-3" />{PRIO[t.priority].label}</span>}
          {t.subtasks.length > 0 && <span className="inline-flex items-center gap-1 num"><ListChecks className="size-3" />{subDone}/{t.subtasks.length}</span>}
          {t.task_comments.length > 0 && <span className="inline-flex items-center gap-1 num"><MessageSquare className="size-3" />{t.task_comments.length}</span>}
          {t.rrule && <Repeat className="size-3" aria-label="wiederkehrend" />}
          {t.project && <span>#{t.project}</span>}
        </span>
      </button>
      {t.assignee_id && <span title={`Zugewiesen: ${name(t.assignee_id)}`}><Avatar name={name(t.assignee_id) || "?"} size={24} /></span>}
    </div>
  );
}

function TaskFields({ t, s, members, scope, tz }: { t?: Task; s: Parameters<typeof fieldError>[0]; members: Member[]; scope: "me" | "family"; tz: string }) {
  const d = t?.due_at ? zonedParts(t.due_at, tz) : null;
  const shared = t ? !!t.household_id : scope === "family";
  return (
    <>
      {t && <input type="hidden" name="id" value={t.id} />}
      <Field label="Titel" htmlFor="tt" error={fieldError(s, "title")}><Input id="tt" name="title" defaultValue={t?.title} required autoFocus={!t} /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Fällig am" htmlFor="td"><Input id="td" type="date" name="due_date" defaultValue={d?.date ?? ""} /></Field>
        <Field label="Uhrzeit" htmlFor="tz" hint="optional"><Input id="tz" type="time" name="due_time" defaultValue={d && d.time !== "23:59" ? d.time : ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priorität" htmlFor="tp"><Select id="tp" name="priority" defaultValue={t?.priority ?? "medium"}>{Object.entries(PRIO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</Select></Field>
        <Field label="Wiederholen" htmlFor="tr"><Select id="tr" name="repeat" defaultValue={t?.rrule?.replace("FREQ=", "") ?? "none"}>
          <option value="none">Nie</option><option value="DAILY">Täglich</option><option value="WEEKLY">Wöchentlich</option><option value="MONTHLY">Monatlich</option><option value="YEARLY">Jährlich</option>
        </Select></Field>
      </div>
      {shared && members.length > 0 && (
        <Field label="Zuständig" htmlFor="ta"><Select id="ta" name="assignee_id" defaultValue={t?.assignee_id ?? ""}><option value="">Niemand</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</Select></Field>
      )}
      <Field label="Projekt / Liste" htmlFor="tpj" hint="optional, z. B. Umzug"><Input id="tpj" name="project" defaultValue={t?.project ?? ""} /></Field>
      <Field label="Beschreibung" htmlFor="tds"><Textarea id="tds" name="description" rows={3} defaultValue={t?.description ?? ""} /></Field>
      {!t && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

function TaskDetail({ t, members, meId, tz, onClose }: { t: Task; members: Member[]; meId: string; tz: string; onClose: () => void }) {
  const [sub, setSub] = useState("");
  const [comment, setComment] = useState("");
  const [pending, start] = useTransition();
  const run = (p: Promise<{ ok: boolean; error?: string; message?: string }>, after?: () => void) => start(async () => { const r = await p; if (r.ok) after?.(); else toast.error(r.error); });
  const name = (id: string) => members.find((m) => m.id === id)?.name ?? (id === meId ? "Du" : "Ehemaliges Mitglied");
  return (
    <ControlledFormDialog title="Aufgabe" action={saveTask} onClose={onClose} wide>
      {(s) => (
        <>
          <TaskFields t={t} s={s} members={members} scope={t.household_id ? "family" : "me"} tz={tz} />
          <div className="space-y-2 border-t border-line pt-4">
            <p className="text-[13px] font-medium">Unteraufgaben</p>
            {[...t.subtasks].sort((a, b) => a.position - b.position || a.title.localeCompare(b.title)).map((st) => (
              <div key={st.id} className="flex items-center gap-2 text-[14px]">
                <input type="checkbox" checked={st.done} onChange={(e) => run(toggleSubtask(st.id, e.target.checked))} aria-label={st.title} className="size-4 accent-[var(--primary)]" />
                <span className={cn("flex-1", st.done && "text-muted line-through")}>{st.title}</span>
                <Button type="button" size="iconSm" variant="ghost" aria-label={`${st.title} löschen`} onClick={() => run(deleteSubtask(st.id))}><Trash2 /></Button>
              </div>
            ))}
            <div className="flex gap-2">
              <Input aria-label="Neue Unteraufgabe" value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Unteraufgabe hinzufügen" maxLength={200}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (sub.trim()) run(addSubtask(t.id, sub), () => setSub("")); } }} />
              <Button type="button" variant="secondary" size="icon" aria-label="Unteraufgabe hinzufügen" disabled={pending || !sub.trim()} onClick={() => run(addSubtask(t.id, sub), () => setSub(""))}><Plus /></Button>
            </div>
          </div>
          {t.household_id && (
            <div className="space-y-2 border-t border-line pt-4">
              <p className="text-[13px] font-medium">Kommentare</p>
              {t.task_comments.sort((a, b) => a.created_at.localeCompare(b.created_at)).map((c) => (
                <div key={c.id} className="rounded-xl bg-field px-3 py-2 text-[13px]"><p className="text-[11px] text-muted">{name(c.author_id)} · {new Date(c.created_at).toLocaleString("de-DE", { dateStyle: "short", timeStyle: "short" })}</p><p className="whitespace-pre-wrap">{c.body}</p></div>
              ))}
              <div className="flex gap-2">
                <Input aria-label="Kommentar" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Kommentar schreiben" maxLength={2000}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (comment.trim()) run(addComment(t.id, comment), () => setComment("")); } }} />
                <Button type="button" variant="secondary" size="sm" disabled={pending || !comment.trim()} onClick={() => run(addComment(t.id, comment), () => setComment(""))}>Senden</Button>
              </div>
            </div>
          )}
          <div className="flex justify-between border-t border-line pt-4 text-[12px] text-muted">
            <span>{t.completed_at && t.completed_by ? `Erledigt von ${name(t.completed_by)}` : ""}</span>
            <Button type="button" size="sm" variant="ghost" className="text-danger" onClick={() => confirm("Aufgabe löschen?") && run(deleteTask(t.id), onClose)}><Trash2 /> Löschen</Button>
          </div>
        </>
      )}
    </ControlledFormDialog>
  );
}
