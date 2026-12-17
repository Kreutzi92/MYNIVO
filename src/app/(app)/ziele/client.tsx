"use client";
import { useState } from "react";
import { Check, Flag, Pause, Pencil, Play, Plus, Target, Trash2, TrendingUp, Trophy, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { formatDate } from "@/lib/dates";
import { GOAL_CATEGORY_LABEL, GOAL_STATUS_LABEL, goalPace, goalProgress } from "@/lib/goals";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { PrivateBadge } from "@/components/ui/private-badge";
import { addGoalUpdate, addMilestone, deleteGoal, deleteMilestone, saveGoal, setGoalStatus, toggleMilestone } from "./actions";

type Category = keyof typeof GOAL_CATEGORY_LABEL;
type Status = keyof typeof GOAL_STATUS_LABEL;
export type Goal = {
  id: string; title: string; description: string | null; category: Category; unit: string | null;
  start_value: number; current_value: number; target_value: number; start_date: string; target_date: string | null;
  status: Status; owner_id: string; visibility: string;
  milestones: { id: string; title: string; target_value: number | null; reached_at: string | null; position: number }[];
  goal_updates: { id: string; value: number; note: string | null; recorded_at: string; user_id: string }[];
};

const num = (v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const withUnit = (v: number, u: string | null) => `${num(v)}${u ? ` ${u}` : ""}`;
const input = (v: number) => String(v).replace(".", ",");

export function GoalsView({ goals, today, scope, canWrite }: { goals: Goal[]; today: string; scope: "me" | "family"; meId: string; canWrite: boolean }) {
  const [tab, setTab] = useState<"active" | "done">("active");
  const [openId, setOpenId] = useState<string | null>(null);
  const active = goals.filter((g) => g.status === "active" || g.status === "paused");
  const finished = goals.filter((g) => g.status === "achieved" || g.status === "abandoned");
  const list = tab === "active" ? active : finished;
  const open = goals.find((g) => g.id === openId) ?? null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Ziele filtern" value={tab} onChange={setTab} options={[{ value: "active", label: `Aktiv (${active.length})` }, { value: "done", label: `Abgeschlossen (${finished.length})` }]} />
        {canWrite && <GoalDialog scope={scope} today={today} />}
      </div>
      {!list.length ? (
        <Card><EmptyState icon={Target} title={tab === "active" ? "Noch keine Ziele" : "Noch nichts abgeschlossen"}
          text={tab === "active" ? "Setze dir ein messbares Ziel – z. B. 10 km laufen, 5 kg abnehmen oder 50 Bücher lesen." : "Erreichte Ziele erscheinen hier."} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((g) => <GoalCard key={g.id} g={g} today={today} canWrite={canWrite} onOpen={() => setOpenId(g.id)} scope={scope} />)}
        </div>
      )}
      {open && <GoalDetail g={open} today={today} canWrite={canWrite} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function GoalCard({ g, today, canWrite, onOpen, scope }: { g: Goal; today: string; canWrite: boolean; onOpen: () => void; scope: "me" | "family" }) {
  const pct = goalProgress(g.start_value, g.current_value, g.target_value);
  const pace = g.status === "active" ? goalPace(g.start_date, g.target_date, pct, today) : null;
  const next = g.milestones.find((m) => !m.reached_at);
  const [edit, setEdit] = useState(false);
  const [update, setUpdate] = useState(false);
  const [pending, run] = useRun();
  const del = useDelete();
  return (
    <Card className={cn("flex flex-col p-5", g.status === "paused" && "opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <button type="button" onClick={onOpen} className="min-w-0 text-left">
          <p className="flex items-center gap-1.5 truncate font-medium">{scope === "family" && g.visibility === "private" && <PrivateBadge />}<span className="truncate">{g.title}</span></p>
          <p className="mt-0.5 flex flex-wrap gap-1.5 text-[12px] text-muted">
            <Badge>{GOAL_CATEGORY_LABEL[g.category]}</Badge>
            {g.status !== "active" && <Badge tone={g.status === "achieved" ? "success" : "neutral"}>{GOAL_STATUS_LABEL[g.status]}</Badge>}
          </p>
        </button>
        {canWrite && (
          <RowMenu label={`Aktionen für ${g.title}`} items={[
            { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
            ...(g.status === "active" ? [
              { icon: <Pause />, text: "Pausieren", onSelect: () => run(setGoalStatus(g.id, "paused")) },
              { icon: <Trophy />, text: "Als erreicht markieren", onSelect: () => run(setGoalStatus(g.id, "achieved")) },
              { icon: <X />, text: "Aufgeben", onSelect: () => run(setGoalStatus(g.id, "abandoned")) },
            ] : [{ icon: <Play />, text: "Wieder aktivieren", onSelect: () => run(setGoalStatus(g.id, "active")) }]),
            { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`Ziel „${g.title}“ mit Verlauf löschen?`, () => deleteGoal(g.id)) },
          ]} />
        )}
      </div>
      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between text-[13px] num">
          <span className="font-semibold">{withUnit(g.current_value, g.unit)}</span>
          <span className="text-muted">Ziel {withUnit(g.target_value, g.unit)}</span>
        </div>
        <Progress value={pct} tone={g.status === "achieved" ? "success" : pace && !pace.onTrack ? "warning" : "primary"} label={`${Math.round(pct)} % von ${g.title}`} />
        <p className="mt-1.5 text-[12px] text-muted num">
          {Math.round(pct)} %
          {pace && (pace.daysLeft >= 0
            ? <> · noch {pace.daysLeft} Tage · <span className={pace.onTrack ? "text-success" : "text-warning"}>{pace.onTrack ? "im Plan" : "hinter dem Plan"}</span></>
            : <> · <span className="text-warning">Zieldatum überschritten</span></>)}
        </p>
      </div>
      {next && <p className="mt-3 flex items-center gap-1.5 text-[12px] text-muted"><Flag className="size-3.5" /> Nächster Meilenstein: {next.title}{next.target_value !== null ? ` (${withUnit(next.target_value, g.unit)})` : ""}</p>}
      <div className="mt-auto pt-4">
        {canWrite && g.status === "active" && <Button size="sm" variant="secondary" className="w-full" disabled={pending} onClick={() => setUpdate(true)}><TrendingUp /> Fortschritt eintragen</Button>}
      </div>
      {edit && <ControlledFormDialog title="Ziel bearbeiten" action={saveGoal} onClose={() => setEdit(false)}>{(s) => <GoalFields g={g} s={s} scope={scope} today={g.start_date} />}</ControlledFormDialog>}
      {update && <UpdateDialog g={g} onClose={() => setUpdate(false)} />}
    </Card>
  );
}

function UpdateDialog({ g, onClose }: { g: Goal; onClose: () => void }) {
  return (
    <ControlledFormDialog title="Fortschritt eintragen" description={g.title} action={addGoalUpdate} onClose={onClose}>
      {(s) => (
        <>
          <input type="hidden" name="goal_id" value={g.id} />
          <Field label={`Neuer Stand${g.unit ? ` (${g.unit})` : ""}`} htmlFor="gu-v" error={fieldError(s, "value")} hint={`Bisher ${withUnit(g.current_value, g.unit)}`}>
            <Input id="gu-v" name="value" inputMode="decimal" className="num" defaultValue={input(g.current_value)} required autoFocus />
          </Field>
          <Field label="Notiz (optional)" htmlFor="gu-n"><Input id="gu-n" name="note" maxLength={500} /></Field>
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </ControlledFormDialog>
  );
}

type S = ActionResult | null;
function GoalFields({ g, s, scope, today }: { g?: Goal; s: S; scope: "me" | "family"; today: string }) {
  return (
    <>
      {g && <input type="hidden" name="id" value={g.id} />}
      <Field label="Ziel" htmlFor="g-t" error={fieldError(s, "title")}><Input id="g-t" name="title" defaultValue={g?.title} required placeholder="z. B. Halbmarathon laufen" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kategorie" htmlFor="g-c"><Select id="g-c" name="category" defaultValue={g?.category ?? "personal"}>
          {Object.entries(GOAL_CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select></Field>
        <Field label="Einheit" htmlFor="g-u" hint="z. B. km, kg, Bücher"><Input id="g-u" name="unit" defaultValue={g?.unit ?? ""} maxLength={20} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Startwert" htmlFor="g-s" error={fieldError(s, "start_value")}><Input id="g-s" name="start_value" inputMode="decimal" className="num" defaultValue={g ? input(g.start_value) : "0"} required /></Field>
        <Field label="Zielwert" htmlFor="g-z" error={fieldError(s, "target_value")}><Input id="g-z" name="target_value" inputMode="decimal" className="num" defaultValue={g ? input(g.target_value) : ""} required /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start" htmlFor="g-sd" error={fieldError(s, "start_date")}><Input id="g-sd" type="date" name="start_date" defaultValue={g?.start_date ?? today} required /></Field>
        <Field label="Zieldatum (optional)" htmlFor="g-td" error={fieldError(s, "target_date")}><Input id="g-td" type="date" name="target_date" defaultValue={g?.target_date ?? ""} /></Field>
      </div>
      <Field label="Beschreibung" htmlFor="g-d"><Textarea id="g-d" name="description" rows={2} defaultValue={g?.description ?? ""} placeholder="Warum ist dir das wichtig?" /></Field>
      {!g && (
        <>
          <Field label="Meilensteine (optional)" htmlFor="g-m" hint="Eine Zeile je Meilenstein, z. B. „5 km am Stück = 5“"><Textarea id="g-m" name="milestones" rows={3} /></Field>
          <VisibilityField scope={scope} />
        </>
      )}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

function GoalDialog({ scope, today }: { scope: "me" | "family"; today: string }) {
  return (
    <FormDialog title="Neues Ziel" action={saveGoal} openParam="ziel" wide trigger={<Button size="sm"><Plus /> Ziel</Button>}>
      {(s) => <GoalFields s={s} scope={scope} today={today} />}
    </FormDialog>
  );
}

function GoalDetail({ g, today, canWrite, onClose }: { g: Goal; today: string; canWrite: boolean; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [pending, run] = useRun();
  const pct = goalProgress(g.start_value, g.current_value, g.target_value);
  const pace = goalPace(g.start_date, g.target_date, pct, today);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={g.title} description={`${GOAL_CATEGORY_LABEL[g.category]} · seit ${formatDate(g.start_date)}${g.target_date ? ` · bis ${formatDate(g.target_date)}` : ""}`} wide>
        <div className="space-y-5">
          {g.description && <p className="text-[14px] text-muted">{g.description}</p>}
          <div>
            <Progress value={pct} label={`${Math.round(pct)} %`} tone={g.status === "achieved" ? "success" : "primary"} />
            <p className="mt-1.5 text-[13px] num">{withUnit(g.current_value, g.unit)} von {withUnit(g.target_value, g.unit)} · {Math.round(pct)} %
              {pace && <span className="text-muted"> · Plan: {Math.round(pace.expected)} %</span>}</p>
          </div>

          <section>
            <h4 className="mb-2 text-[13px] font-medium text-muted">Meilensteine</h4>
            {!g.milestones.length && <p className="text-[13px] text-muted">Noch keine Meilensteine.</p>}
            <ul className="space-y-1">
              {g.milestones.map((m) => (
                <li key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-field">
                  <input type="checkbox" checked={!!m.reached_at} disabled={!canWrite || pending} onChange={(e) => run(toggleMilestone(m.id, e.target.checked))} aria-label={m.title} className="size-4 accent-[var(--primary)]" />
                  <span className={cn("flex-1 text-[14px]", m.reached_at && "text-muted line-through")}>{m.title}{m.target_value !== null && <span className="text-muted num"> · {withUnit(m.target_value, g.unit)}</span>}</span>
                  {m.reached_at && <span className="text-[12px] text-success">{formatDate(m.reached_at.slice(0, 10))}</span>}
                  {canWrite && <Button size="iconSm" variant="ghost" aria-label={`${m.title} löschen`} onClick={() => run(deleteMilestone(m.id))}><Trash2 /></Button>}
                </li>
              ))}
            </ul>
            {canWrite && (
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!title.trim()) return; run(async () => { const r = await addMilestone(g.id, title, value); if (r.ok) { setTitle(""); setValue(""); } return r; }); }}>
                <Input aria-label="Neuer Meilenstein" placeholder="Neuer Meilenstein" value={title} onChange={(e) => setTitle(e.target.value)} className="h-10" />
                <Input aria-label="Wert (optional)" placeholder={g.unit ?? "Wert"} value={value} onChange={(e) => setValue(e.target.value)} inputMode="decimal" className="h-10 w-24 num" />
                <Button type="submit" size="icon" aria-label="Meilenstein hinzufügen" disabled={pending || !title.trim()}><Check /></Button>
              </form>
            )}
          </section>

          <section>
            <h4 className="mb-2 text-[13px] font-medium text-muted">Verlauf</h4>
            {!g.goal_updates.length ? <p className="text-[13px] text-muted">Noch keine Fortschritte eingetragen.</p> : (
              <ul className="max-h-56 space-y-1 overflow-auto text-[13px]">
                {[...g.goal_updates].reverse().map((u) => (
                  <li key={u.id} className="flex justify-between gap-3 rounded-lg px-2 py-1 odd:bg-field">
                    <span className="text-muted">{new Date(u.recorded_at).toLocaleDateString("de-DE")}{u.note ? ` · ${u.note}` : ""}</span>
                    <span className="num font-medium">{withUnit(u.value, g.unit)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
