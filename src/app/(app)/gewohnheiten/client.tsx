"use client";
import { useOptimistic, useState, useTransition } from "react";
import {
  Archive, ArchiveRestore, BookOpen, Check, Droplets, Dumbbell, Flame, Footprints, Leaf, Minus, Moon, Pencil, Plus, Repeat,
  Smartphone, Sun, Trash2, Utensils, Brain, Heart, type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { notify, RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { Avatar } from "@/components/shell/avatar";
import { addDays, fromISO } from "@/lib/dates";
import { FREQUENCY_LABEL, PERIOD_NOUN, bestStreak, completionRate, countsByPeriod, currentStreak, periodKey, type Frequency } from "@/lib/goals";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { PrivateBadge } from "@/components/ui/private-badge";
import { archiveHabit, deleteHabit, saveHabit, setHabitCount } from "./actions";

export type Habit = {
  id: string; name: string; icon: string; color: string; frequency: Frequency; target_per_period: number; archived: boolean;
  owner_id: string; household_id?: string | null; created_at: string; habit_entries: { user_id: string; entry_date: string; count: number }[];
};
type Member = { id: string; name: string; color: string };

export const HABIT_ICONS: Record<string, LucideIcon> = {
  check: Check, water: Droplets, sport: Dumbbell, walk: Footprints, read: BookOpen, sleep: Moon, morning: Sun,
  food: Utensils, mind: Brain, nature: Leaf, heart: Heart, phone: Smartphone,
};
const ICON_LABEL: Record<string, string> = {
  check: "Häkchen", water: "Wasser", sport: "Sport", walk: "Gehen", read: "Lesen", sleep: "Schlaf", morning: "Morgen",
  food: "Essen", mind: "Achtsamkeit", nature: "Natur", heart: "Herz", phone: "Handy",
};
const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#3B82F6", "#EC4899", "#14B8A6", "#8B5CF6"];
const WD = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];

export function HabitsView({ habits, today, weekStart, meId, scope, canWrite, members }: {
  habits: Habit[]; today: string; weekStart: number; meId: string; scope: "me" | "family"; canWrite: boolean; members: Member[];
}) {
  const [showArchived, setShowArchived] = useState(false);
  const active = habits.filter((h) => !h.archived);
  const archived = habits.filter((h) => h.archived);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const mine = (h: Habit) => h.habit_entries.filter((e) => e.user_id === meId);
  const doneToday = active.filter((h) => h.frequency === "daily" && (countsByPeriod(mine(h), "daily").get(today) ?? 0) >= h.target_per_period).length;
  const dailyCount = active.filter((h) => h.frequency === "daily").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[14px] text-muted">{dailyCount > 0 ? <>Heute <strong className="text-fg num">{doneToday} von {dailyCount}</strong> täglichen Gewohnheiten erledigt.</> : "Kleine Schritte, jeden Tag."}</p>
        {canWrite && <HabitDialog scope={scope} />}
      </div>
      {!active.length ? (
        <Card><EmptyState icon={Repeat} title="Noch keine Gewohnheiten" text="Zum Beispiel: 2 Liter trinken, 10 Minuten lesen, 3× pro Woche Sport." /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {active.map((h) => <HabitCard key={h.id} h={h} today={today} days={days} weekStart={weekStart} meId={meId} scope={scope} canWrite={canWrite} members={members} />)}
        </div>
      )}
      {archived.length > 0 && (
        <div>
          <Button variant="ghost" size="sm" onClick={() => setShowArchived((v) => !v)}><Archive /> Archiv ({archived.length})</Button>
          {showArchived && (
            <ul className="mt-2 divide-y divide-line rounded-2xl bg-card px-4 shadow-soft">
              {archived.map((h) => <ArchivedRow key={h.id} h={h} canWrite={canWrite} />)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function ArchivedRow({ h, canWrite }: { h: Habit; canWrite: boolean }) {
  const [pending, run] = useRun();
  const del = useDelete();
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="flex-1 text-muted">{h.name}</span>
      {canWrite && <>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(archiveHabit(h.id, false))}><ArchiveRestore /> Reaktivieren</Button>
        <Button size="iconSm" variant="ghost" aria-label={`${h.name} löschen`} onClick={() => del(`„${h.name}“ mit Verlauf löschen?`, () => deleteHabit(h.id))}><Trash2 /></Button>
      </>}
    </li>
  );
}

function HabitCard({ h, today, days, weekStart, meId, scope, canWrite, members }: {
  h: Habit; today: string; days: string[]; weekStart: number; meId: string; scope: "me" | "family"; canWrite: boolean; members: Member[];
}) {
  const [, start] = useTransition();
  const [optimistic, setOpt] = useOptimistic(h.habit_entries, (state, u: { date: string; count: number }) => [
    ...state.filter((e) => !(e.user_id === meId && e.entry_date === u.date)),
    ...(u.count > 0 ? [{ user_id: meId, entry_date: u.date, count: u.count }] : []),
  ]);
  const [edit, setEdit] = useState(false);
  const [pending, run] = useRun();
  const del = useDelete();
  const mine = optimistic.filter((e) => e.user_id === meId);
  const byDay = countsByPeriod(mine, "daily");
  const streak = currentStreak(mine, h.frequency, h.target_per_period, today, weekStart);
  const best = Math.max(streak, bestStreak(mine, h.frequency, h.target_per_period, weekStart));
  const periodNow = countsByPeriod(mine, h.frequency, weekStart).get(periodKey(today, h.frequency, weekStart)) ?? 0;
  const rate = h.frequency === "daily" ? completionRate(mine, h.target_per_period, today, 30, h.created_at.slice(0, 10)) : null;
  const Icon = HABIT_ICONS[h.icon] ?? Check;
  const target = h.target_per_period;
  // Tägliches Ziel >1 (z. B. 8 Gläser) → Zähler; sonst Abhaken (1 pro Tag)
  const counter = h.frequency === "daily" && target > 1;

  const set = (date: string, count: number) => start(async () => {
    setOpt({ date, count });
    notify(await setHabitCount(h.id, date, count));
  });
  const todayCount = byDay.get(today) ?? 0;
  const others = scope === "family"
    ? members.filter((m) => m.id !== meId && optimistic.some((e) => e.user_id === m.id && periodKey(e.entry_date, h.frequency, weekStart) === periodKey(today, h.frequency, weekStart)))
    : [];

  return (
    <Card className="p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl text-white" style={{ background: h.color }}><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate font-medium">{scope === "family" && !h.household_id && <PrivateBadge />}<span className="truncate">{h.name}</span></p>
          <p className="text-[12px] text-muted num">
            {target}× {FREQUENCY_LABEL[h.frequency]}
            {h.frequency !== "daily" && <> · diese {h.frequency === "weekly" ? "Woche" : "Monat"}: {periodNow}/{target}</>}
          </p>
        </div>
        <div className="text-right">
          <p className={cn("flex items-center justify-end gap-1 text-[15px] font-semibold num", streak > 0 ? "text-warning" : "text-muted")}><Flame className="size-4" />{streak}</p>
          <p className="text-[11px] text-muted">{PERIOD_NOUN[h.frequency][streak === 1 ? 0 : 1]} Serie</p>
        </div>
        {canWrite && (
          <RowMenu label={`Aktionen für ${h.name}`} items={[
            { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
            { icon: <Archive />, text: "Archivieren", onSelect: () => run(archiveHabit(h.id, true)) },
            { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`„${h.name}“ mit Verlauf löschen?`, () => deleteHabit(h.id)) },
          ]} />
        )}
      </div>

      {counter ? (
        <div className="mt-4 flex items-center gap-3">
          <Button size="icon" variant="secondary" aria-label={`${h.name}: eins weniger`} disabled={!todayCount || pending} onClick={() => set(today, todayCount - 1)}><Minus /></Button>
          <div className="flex-1">
            <div className="mb-1 flex justify-between text-[13px] num"><span className="font-semibold">{todayCount} / {target}</span><span className="text-muted">heute</span></div>
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: Math.min(target, 20) }, (_, i) => (
                <span key={i} className="h-2 flex-1 rounded-full" style={{ background: i < todayCount ? h.color : "var(--field)" }} />
              ))}
            </div>
          </div>
          <Button size="icon" aria-label={`${h.name}: eins mehr`} disabled={todayCount >= 100 || pending} onClick={() => set(today, todayCount + 1)} style={{ background: h.color }}><Plus /></Button>
        </div>
      ) : null}

      <div className="mt-4 grid grid-cols-7 gap-1.5" role="group" aria-label={`${h.name} – letzte 7 Tage`}>
        {days.map((d) => {
          const c = byDay.get(d) ?? 0;
          const full = c >= (h.frequency === "daily" ? target : 1);
          const isToday = d === today;
          const label = `${h.name} am ${fromISO(d).toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}${full ? " – erledigt" : ""}`;
          return (
            <button key={d} type="button" aria-pressed={full} aria-label={label} disabled={!canWrite || pending}
              onClick={() => set(d, counter ? (full ? 0 : target) : full ? 0 : 1)}
              className={cn("flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] transition", isToday ? "font-semibold text-fg" : "text-muted", "hover:bg-field disabled:cursor-default")}>
              {WD[fromISO(d).getUTCDay()]}
              <span className={cn("grid size-8 place-items-center rounded-full border-2 transition", full ? "border-transparent text-white" : c > 0 ? "border-dashed" : "border-line")}
                style={full ? { background: h.color } : c > 0 ? { borderColor: h.color } : undefined}>
                {full ? <Check className="size-4" strokeWidth={3} /> : c > 0 ? <span className="num text-[10px]" style={{ color: h.color }}>{c}</span> : null}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted">
        <span className="num">Beste Serie: {best} {PERIOD_NOUN[h.frequency][best === 1 ? 0 : 1]}{rate !== null && <> · {Math.round(rate * 100)} % der letzten 30 Tage</>}</span>
        {others.length > 0 && (
          <span className="flex items-center gap-1">{others.map((m) => <Avatar key={m.id} name={m.name} color={m.color} size={18} />)} auch dabei</span>
        )}
      </div>
      {edit && <ControlledFormDialog title="Gewohnheit bearbeiten" action={saveHabit} onClose={() => setEdit(false)}>{(s) => <HabitFields h={h} s={s} scope={scope} />}</ControlledFormDialog>}
    </Card>
  );
}

function HabitFields({ h, s, scope }: { h?: Habit; s: ActionResult | null; scope: "me" | "family" }) {
  const [icon, setIcon] = useState(h?.icon ?? "check");
  const [color, setColor] = useState(h?.color ?? COLORS[0]);
  return (
    <>
      {h && <input type="hidden" name="id" value={h.id} />}
      <Field label="Name" htmlFor="h-n" error={fieldError(s, "name")}><Input id="h-n" name="name" defaultValue={h?.name} required placeholder="z. B. 10 Minuten lesen" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Wie oft?" htmlFor="h-t" error={fieldError(s, "target_per_period")}><Input id="h-t" name="target_per_period" type="number" min={1} max={100} defaultValue={h?.target_per_period ?? 1} className="num" required /></Field>
        <Field label="Zeitraum" htmlFor="h-f"><Select id="h-f" name="frequency" defaultValue={h?.frequency ?? "daily"}>
          <option value="daily">pro Tag</option><option value="weekly">pro Woche</option><option value="monthly">pro Monat</option>
        </Select></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-muted">Symbol</legend>
        <input type="hidden" name="icon" value={icon} />
        <div className="grid grid-cols-6 gap-1.5">
          {Object.entries(HABIT_ICONS).map(([k, I]) => (
            <button key={k} type="button" aria-label={ICON_LABEL[k]} aria-pressed={icon === k} onClick={() => setIcon(k)}
              className={cn("grid h-10 place-items-center rounded-xl border", icon === k ? "border-transparent text-white" : "border-line text-muted hover:bg-field")}
              style={icon === k ? { background: color } : undefined}><I className="size-4" /></button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-muted">Farbe</legend>
        <input type="hidden" name="color" value={color} />
        <div className="flex flex-wrap gap-2">
          {COLORS.map((c) => <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
            className={cn("size-8 rounded-full ring-offset-2 ring-offset-[var(--card)]", color === c && "ring-2 ring-[var(--fg)]")} style={{ background: c }} />)}
        </div>
      </fieldset>
      {!h && <VisibilityField scope={scope} />}
      {scope === "family" && !h && <p className="text-[12px] text-muted">Gemeinsame Gewohnheit: Jedes Mitglied hakt für sich ab, alle sehen, wer schon dabei war.</p>}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

function HabitDialog({ scope }: { scope: "me" | "family" }) {
  return (
    <FormDialog title="Neue Gewohnheit" action={saveHabit} openParam="gewohnheit" trigger={<Button size="sm"><Plus /> Gewohnheit</Button>}>
      {(s) => <HabitFields s={s} scope={scope} />}
    </FormDialog>
  );
}
