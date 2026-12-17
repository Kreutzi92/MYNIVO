"use client";
import { useMemo, useState, useTransition } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, Check, HeartPulse, Moon, Pill, Plus, Power, Scale, Footprints, Trash2, Undo2, Droplets, Pencil } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { notify, RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { addDays, formatDate } from "@/lib/dates";
import { MOODS, SCALE_LABELS, METRIC_META, METRIC_ORDER, average, bmi, bmiCategory, formatMetric, type HealthMetric } from "@/lib/health";
import { cn } from "@/lib/utils";
import {
  addHealthEntry, addMedication, deleteHealthEntry, deleteMedication, deleteMood, logMedication, quickMood, saveCheckin, toggleMedication, undoMedicationLog,
} from "./actions";

export type Entry = { id: string; metric: HealthMetric; value: number | null; value2: number | null; recorded_on: string; recorded_at: string; activity_type: string | null; note: string | null };
export type Mood = { entry_date: string; mood: number; sleep_quality: number | null; stress: number | null; energy: number | null; thoughts: string | null };
export type Med = { id: string; name: string; dosage: string | null; times_of_day: string[]; active: boolean; note: string | null; taken: { id: string; taken_at: string }[] };

type Trend = "weight_kg" | "mood" | "sleep_hours" | "steps";

export function HealthView({ today, tz, entries, moods, meds }: { today: string; tz: string; entries: Entry[]; moods: Mood[]; meds: Med[] }) {
  const latest = (m: HealthMetric) => entries.find((e) => e.metric === m) ?? null;
  const since = (m: HealthMetric, days: number) => entries.filter((e) => e.metric === m && e.recorded_on > addDays(today, -days));
  const weight = latest("weight_kg");
  const height = latest("height_cm");
  const weights = entries.filter((e) => e.metric === "weight_kg");
  const weight30 = weights.find((e) => e.recorded_on <= addDays(today, -30));
  const b = weight?.value && height?.value ? bmi(weight.value, height.value) : null;
  const sleep7 = average(since("sleep_hours", 7).map((e) => e.value));
  const steps7 = average(dailySums(since("steps", 7)));
  const water = dailySums(entries.filter((e) => e.metric === "water_ml" && e.recorded_on === today))[0] ?? null;
  const bp = latest("blood_pressure");
  const todayMood = moods.find((m) => m.entry_date === today) ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <CheckinCard today={today} mood={todayMood} />
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-medium">Schnell erfassen</h3>
            <EntryDialog today={today} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["weight_kg", "sleep_hours", "steps", "water_ml"] as const).map((m) => <QuickMetric key={m} metric={m} today={today} />)}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={<Scale />} label="Gewicht" value={weight ? formatMetric("weight_kg", weight.value) : "–"}
          sub={weight && weight30?.value && weight.value ? `${fmtDelta(weight.value - weight30.value, 1)} kg in 30 Tagen` : weight ? `am ${formatDate(weight.recorded_on)}` : "Noch kein Eintrag"} />
        <Kpi icon={<Moon />} label="Schlaf Ø 7 Tage" value={sleep7 !== null ? `${sleep7.toLocaleString("de-DE", { maximumFractionDigits: 1 })} h` : "–"} sub={sleep7 !== null ? (sleep7 < 7 ? "unter 7 Stunden" : "im empfohlenen Bereich") : "Noch kein Eintrag"} />
        <Kpi icon={<Footprints />} label="Schritte Ø 7 Tage" value={steps7 !== null ? Math.round(steps7).toLocaleString("de-DE") : "–"} sub={water !== null ? `Wasser heute: ${water.toLocaleString("de-DE")} ml` : "Wasser heute: –"} />
        <Kpi icon={<HeartPulse />} label="Blutdruck" value={bp ? formatMetric("blood_pressure", bp.value, bp.value2).replace(" mmHg", "") : "–"} sub={bp ? `mmHg · ${formatDate(bp.recorded_on)}` : "Noch kein Eintrag"} />
      </div>
      {b !== null && (
        <p className="text-[12px] text-muted">BMI {b.toLocaleString("de-DE")} · {bmiCategory(b)} – nur eine grobe Orientierung, berücksichtigt z. B. keine Muskelmasse.</p>
      )}

      <TrendCard today={today} entries={entries} moods={moods} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Medications meds={meds} tz={tz} />
        <History entries={entries} moods={moods} />
      </div>
    </div>
  );
}

function fmtDelta(v: number, d: number) {
  const s = v.toLocaleString("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
  return v > 0 ? `+${s}` : s;
}

/** Summe pro Tag (Schritte, Wasser), neueste zuerst. */
function dailySums(es: Entry[]) {
  const m = new Map<string, number>();
  for (const e of es) m.set(e.recorded_on, (m.get(e.recorded_on) ?? 0) + (e.value ?? 0));
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([, v]) => v);
}

function Kpi({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <Card className="p-4">
      <p className="flex items-center gap-1.5 text-[12px] text-muted [&_svg]:size-3.5">{icon}{label}</p>
      <p className="mt-1 text-[20px] font-semibold tracking-tight num">{value}</p>
      <p className="mt-0.5 truncate text-[12px] text-muted">{sub}</p>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Check-in
// ---------------------------------------------------------------------------
function CheckinCard({ today, mood }: { today: string; mood: Mood | null }) {
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<number | null>(null);
  const current = picked ?? mood?.mood ?? null;
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-medium">Wie geht es dir heute?</h3>
          <p className="text-[12px] text-muted">Ein Tipp genügt. Details optional.</p>
        </div>
        <CheckinDialog today={today} mood={mood} />
      </div>
      <div role="radiogroup" aria-label="Stimmung heute" className="mt-4 grid grid-cols-5 gap-2">
        {MOODS.map((m) => {
          const active = current === m.value;
          return (
            <button key={m.value} type="button" role="radio" aria-checked={active} aria-label={m.label} disabled={pending}
              onClick={() => { setPicked(m.value); start(async () => { if (!notify(await quickMood(m.value, today))) setPicked(null); }); }}
              className={cn("flex flex-col items-center gap-1 rounded-2xl border p-2 transition", active ? "border-transparent bg-field" : "border-line hover:bg-field")}
              style={active ? { boxShadow: `inset 0 0 0 2px ${m.color}` } : undefined}>
              <m.Face className="size-9" style={{ color: m.color }} />
              <span className="text-[11px] text-muted">{m.short}</span>
            </button>
          );
        })}
      </div>
      {mood && (mood.energy || mood.stress || mood.sleep_quality) && (
        <p className="mt-3 text-[12px] text-muted">
          {mood.energy ? `Energie ${SCALE_LABELS.energy[mood.energy - 1]}` : ""}
          {mood.stress ? ` · Stress ${SCALE_LABELS.stress[mood.stress - 1]}` : ""}
          {mood.sleep_quality ? ` · Schlaf ${SCALE_LABELS.sleep_quality[mood.sleep_quality - 1]}` : ""}
        </p>
      )}
    </Card>
  );
}

function ScaleField({ name, label, kind, value }: { name: string; label: string; kind: keyof typeof SCALE_LABELS; value?: number | null }) {
  return (
    <Field label={label} htmlFor={`ci-${name}`}>
      <Select id={`ci-${name}`} name={name} defaultValue={value ?? ""}>
        <option value="">Keine Angabe</option>
        {SCALE_LABELS[kind].map((l, i) => <option key={l} value={i + 1}>{i + 1} – {l}</option>)}
      </Select>
    </Field>
  );
}

function CheckinDialog({ today, mood }: { today: string; mood: Mood | null }) {
  return (
    <FormDialog title="Täglicher Check-in" description="Nur für dich sichtbar." action={saveCheckin} openParam="checkin"
      trigger={<Button size="sm" variant="secondary"><Pencil /> Check-in</Button>}>
      {(s) => (
        <>
          <input type="hidden" name="entry_date" value={today} />
          <Field label="Stimmung" error={fieldError(s, "mood")}>
            <div className="grid grid-cols-5 gap-2">
              {MOODS.map((m) => (
                <label key={m.value} className="flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-line p-2 has-[:checked]:bg-field has-[:checked]:ring-2 has-[:checked]:ring-primary">
                  <input type="radio" name="mood" value={m.value} defaultChecked={mood?.mood === m.value} className="sr-only" aria-label={m.label} />
                  <m.Face className="size-8" style={{ color: m.color }} />
                  <span className="text-[11px] text-muted">{m.short}</span>
                </label>
              ))}
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <ScaleField name="energy" label="Energie" kind="energy" value={mood?.energy} />
            <ScaleField name="stress" label="Stress" kind="stress" value={mood?.stress} />
            <ScaleField name="sleep_quality" label="Schlaf" kind="sleep_quality" value={mood?.sleep_quality} />
          </div>
          <Field label="Gedanken (optional)" htmlFor="ci-t"><Textarea id="ci-t" name="thoughts" rows={3} defaultValue={mood?.thoughts ?? ""} placeholder="Was hat dich heute beschäftigt?" /></Field>
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------
// Einträge
// ---------------------------------------------------------------------------
function QuickMetric({ metric, today }: { metric: HealthMetric; today: string }) {
  const meta = METRIC_META[metric];
  const [v, setV] = useState("");
  const [pending, start] = useTransition();
  const submit = () => {
    if (!v.trim()) return;
    const fd = new FormData();
    fd.set("metric", metric); fd.set("recorded_on", today); fd.set("value", v);
    start(async () => { if (notify(await addHealthEntry(null, fd))) setV(""); });
  };
  return (
    <form className="rounded-xl bg-field p-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <label htmlFor={`q-${metric}`} className="mb-1 block px-1 text-[12px] text-muted">{meta.label}{meta.unit ? ` (${meta.unit})` : ""}</label>
      <div className="flex gap-1">
        <Input id={`q-${metric}`} inputMode="decimal" className="h-9 bg-card num" placeholder={meta.placeholder} value={v} onChange={(e) => setV(e.target.value)} />
        <Button type="submit" size="iconSm" aria-label={`${meta.label} speichern`} disabled={pending || !v.trim()}><Check /></Button>
      </div>
    </form>
  );
}

function EntryDialog({ today }: { today: string }) {
  const [metric, setMetric] = useState<HealthMetric>("weight_kg");
  const meta = METRIC_META[metric];
  const noValue = metric === "symptom" || metric === "sick_day";
  return (
    <FormDialog title="Gesundheitswert eintragen" action={addHealthEntry} openParam="gewicht"
      trigger={<Button size="sm" variant="secondary"><Plus /> Eintrag</Button>}>
      {(s) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Was?" htmlFor="he-m"><Select id="he-m" name="metric" value={metric} onChange={(e) => setMetric(e.target.value as HealthMetric)}>
              {METRIC_ORDER.map((m) => <option key={m} value={m}>{METRIC_META[m].label}</option>)}
            </Select></Field>
            <Field label="Datum" htmlFor="he-d" error={fieldError(s, "recorded_on")}><Input id="he-d" type="date" name="recorded_on" defaultValue={today} max={today} required /></Field>
          </div>
          {!noValue && (
            <div className={cn("grid gap-3", metric === "blood_pressure" && "grid-cols-2")}>
              <Field label={metric === "blood_pressure" ? "Systolisch" : `Wert${meta.unit ? ` (${meta.unit})` : ""}`} htmlFor="he-v" error={fieldError(s, "value")}>
                <Input id="he-v" name="value" inputMode="decimal" className="num" placeholder={meta.placeholder} required autoFocus />
              </Field>
              {metric === "blood_pressure" && <Field label="Diastolisch" htmlFor="he-v2" error={fieldError(s, "value2")}><Input id="he-v2" name="value2" inputMode="numeric" className="num" placeholder="80" required /></Field>}
            </div>
          )}
          {metric === "activity_min" && <Field label="Aktivität" htmlFor="he-a"><Input id="he-a" name="activity_type" placeholder="z. B. Radfahren" /></Field>}
          <Field label={metric === "symptom" ? "Beschwerde" : "Notiz (optional)"} htmlFor="he-n" error={fieldError(s, "note")}>
            <Textarea id="he-n" name="note" rows={2} placeholder={metric === "symptom" ? "z. B. Kopfschmerzen seit dem Morgen" : ""} required={metric === "symptom"} />
          </Field>
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------
// Verlauf (Diagramm)
// ---------------------------------------------------------------------------
const TRENDS: { value: Trend; label: string }[] = [
  { value: "weight_kg", label: "Gewicht" }, { value: "mood", label: "Stimmung" }, { value: "sleep_hours", label: "Schlaf" }, { value: "steps", label: "Schritte" },
];

function TrendCard({ today, entries, moods }: { today: string; entries: Entry[]; moods: Mood[] }) {
  const [trend, setTrend] = useState<Trend>("weight_kg");
  const [days, setDays] = useState<"30" | "90" | "365">("30");
  const data = useMemo(() => {
    const from = addDays(today, -Number(days) + 1);
    if (trend === "mood") {
      return moods.filter((m) => m.entry_date >= from).map((m) => ({ date: m.entry_date, v: m.mood, v2: m.energy })).sort((a, b) => a.date.localeCompare(b.date));
    }
    const byDay = new Map<string, number[]>();
    for (const e of entries) if (e.metric === trend && e.recorded_on >= from && e.value !== null) byDay.set(e.recorded_on, [...(byDay.get(e.recorded_on) ?? []), e.value]);
    return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, vs]) => ({
      date, v: trend === "steps" ? vs.reduce((a, b) => a + b, 0) : Math.round((vs.reduce((a, b) => a + b, 0) / vs.length) * 10) / 10, v2: null as number | null,
    }));
  }, [trend, days, today, entries, moods]);
  const unit = trend === "mood" ? "" : METRIC_META[trend].unit;
  const label = TRENDS.find((t) => t.value === trend)!.label;
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Verlauf</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Segmented label="Kennzahl" size="sm" value={trend} onChange={setTrend} options={TRENDS} />
          <Segmented label="Zeitraum" size="sm" value={days} onChange={setDays} options={[{ value: "30", label: "30 T" }, { value: "90", label: "90 T" }, { value: "365", label: "1 J" }]} />
        </div>
      </CardHeader>
      <div className="px-3 pb-4 sm:px-5">
        {data.length < 2 ? (
          <p className="py-10 text-center text-[13px] text-muted">Für ein Diagramm braucht es mindestens zwei Einträge im Zeitraum.</p>
        ) : (
          <div className="h-56" role="img" aria-label={`${label} der letzten ${days} Tage`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d).slice(0, 6)} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={32} />
                <YAxis domain={trend === "mood" ? [1, 5] : ["auto", "auto"]} allowDecimals={trend !== "mood"} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={48}
                  tickFormatter={(v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: 1, notation: v >= 10000 ? "compact" : "standard" })} />
                <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12 }}
                  labelFormatter={(d) => formatDate(String(d))}
                  formatter={(v, n) => [`${Number(v).toLocaleString("de-DE", { maximumFractionDigits: 1 })}${unit && !unit.startsWith("/") ? ` ${unit}` : ""}`, n === "v2" ? "Energie" : label]} />
                <Line type="monotone" dataKey="v" name="v" stroke="var(--series-1)" strokeWidth={2} dot={data.length < 40 ? { r: 2.5, strokeWidth: 0, fill: "var(--series-1)" } : false} isAnimationActive={false} connectNulls />
                {trend === "mood" && <Line type="monotone" dataKey="v2" name="v2" stroke="var(--series-2)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} connectNulls />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
        {trend === "mood" && data.length >= 2 && (
          <p className="mt-2 flex gap-4 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[var(--series-1)]" /> Stimmung</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded border-t-2 border-dashed border-[var(--series-2)]" /> Energie</span>
          </p>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Medikamente
// ---------------------------------------------------------------------------
function Medications({ meds, tz }: { meds: Med[]; tz: string }) {
  const [pending, run] = useRun();
  const del = useDelete();
  const active = meds.filter((m) => m.active);
  const inactive = meds.filter((m) => !m.active);
  const time = (iso: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2"><Pill className="size-4 text-primary" /> Medikamente</CardTitle>
        <FormDialog title="Medikament hinzufügen" description="Erinnerungen kommen als Benachrichtigung in MYNIVO." action={addMedication}
          trigger={<Button size="sm" variant="secondary"><Plus /> Hinzufügen</Button>}>
          {(s) => (
            <>
              <Field label="Name" htmlFor="md-n" error={fieldError(s, "name")}><Input id="md-n" name="name" required placeholder="z. B. Vitamin D" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Dosierung" htmlFor="md-d"><Input id="md-d" name="dosage" placeholder="1 Tablette" /></Field>
                <Field label="Uhrzeiten" htmlFor="md-t" hint="z. B. 08:00, 20:00"><Input id="md-t" name="times" placeholder="08:00" /></Field>
              </div>
              <Field label="Notiz" htmlFor="md-x"><Textarea id="md-x" name="note" rows={2} /></Field>
              <SubmitButton className="w-full">Speichern</SubmitButton>
            </>
          )}
        </FormDialog>
      </CardHeader>
      <div className="px-5 pb-5">
        {!meds.length ? (
          <EmptyState icon={Pill} title="Keine Medikamente" text="Plane regelmäßige Einnahmen und hake sie täglich ab." />
        ) : (
          <ul className="divide-y divide-line">
            {active.map((m) => {
              const due = m.times_of_day.length || 1;
              const done = m.taken.length >= due;
              const last = m.taken.at(-1);
              return (
                <li key={m.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{m.name} {m.dosage && <span className="font-normal text-muted">· {m.dosage}</span>}</p>
                    <p className="text-[12px] text-muted num">
                      {m.times_of_day.length ? m.times_of_day.join(", ") + " Uhr" : "nach Bedarf"} · heute {m.taken.length}/{due}
                      {last && <> · zuletzt {time(last.taken_at)}</>}
                    </p>
                  </div>
                  {last && <Button size="iconSm" variant="ghost" aria-label={`Letzte Einnahme von ${m.name} rückgängig`} disabled={pending} onClick={() => run(undoMedicationLog(last.id))}><Undo2 /></Button>}
                  <Button size="sm" variant={done ? "secondary" : "primary"} disabled={pending} onClick={() => run(logMedication(m.id))} aria-label={`${m.name} eingenommen`}>
                    {done ? <><Check /> Erledigt</> : "Eingenommen"}
                  </Button>
                  <RowMenu label={`Aktionen für ${m.name}`} items={[
                    { icon: <Power />, text: "Pausieren", onSelect: () => run(toggleMedication(m.id, false)) },
                    { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`${m.name} mit allen Einnahmen löschen?`, () => deleteMedication(m.id)) },
                  ]} />
                </li>
              );
            })}
            {inactive.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3 text-muted">
                <p className="min-w-0 flex-1 truncate">{m.name} <Badge>pausiert</Badge></p>
                <Button size="sm" variant="ghost" onClick={() => run(toggleMedication(m.id, true))}>Fortsetzen</Button>
                <Button size="iconSm" variant="ghost" aria-label={`${m.name} löschen`} onClick={() => del(`${m.name} löschen?`, () => deleteMedication(m.id))}><Trash2 /></Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Tagebuch / letzte Einträge
// ---------------------------------------------------------------------------
const ICONS: Partial<Record<HealthMetric, React.ReactNode>> = {
  weight_kg: <Scale />, sleep_hours: <Moon />, steps: <Footprints />, water_ml: <Droplets />, activity_min: <Activity />, blood_pressure: <HeartPulse />, resting_hr: <HeartPulse />,
};

function History({ entries, moods }: { entries: Entry[]; moods: Mood[] }) {
  const [show, setShow] = useState(15);
  const [editMood, setEditMood] = useState<Mood | null>(null);
  const del = useDelete();
  const rows = useMemo(() => [
    ...entries.map((e) => ({ kind: "entry" as const, date: e.recorded_on, at: e.recorded_at, e })),
    ...moods.map((m) => ({ kind: "mood" as const, date: m.entry_date, at: `${m.entry_date}T23:59:59`, m })),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at)), [entries, moods]);
  return (
    <Card>
      <CardHeader><CardTitle>Tagebuch</CardTitle></CardHeader>
      <div className="px-5 pb-5">
        {!rows.length ? (
          <EmptyState icon={HeartPulse} title="Noch keine Einträge" text="Erfasse Gewicht, Schlaf oder deine Stimmung – alles bleibt privat." />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {rows.slice(0, show).map((r) => r.kind === "entry" ? (
                <li key={r.e.id} className="flex items-center gap-3 py-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-field text-muted [&_svg]:size-4">{ICONS[r.e.metric] ?? <Activity />}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px]">{METRIC_META[r.e.metric].label}{r.e.activity_type ? ` · ${r.e.activity_type}` : ""} <span className="num font-medium">{r.e.metric !== "symptom" ? formatMetric(r.e.metric, r.e.value, r.e.value2) : ""}</span></p>
                    <p className="truncate text-[12px] text-muted">{formatDate(r.date)}{r.e.note ? ` · ${r.e.note}` : ""}</p>
                  </div>
                  <Button size="iconSm" variant="ghost" aria-label={`${METRIC_META[r.e.metric].label} vom ${formatDate(r.date)} löschen`} onClick={() => del("Eintrag löschen?", () => deleteHealthEntry(r.e.id))}><Trash2 /></Button>
                </li>
              ) : (
                <li key={`m-${r.m.entry_date}`} className="flex items-center gap-3 py-2.5">
                  {(() => { const M = MOODS[r.m.mood - 1]; return <M.Face className="size-8 shrink-0" style={{ color: M.color }} />; })()}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px]">Stimmung: {MOODS[r.m.mood - 1].label}</p>
                    <p className="truncate text-[12px] text-muted">{formatDate(r.date)}{r.m.thoughts ? ` · ${r.m.thoughts}` : ""}</p>
                  </div>
                  <RowMenu label={`Check-in vom ${formatDate(r.date)}`} items={[
                    { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEditMood(r.m) },
                    { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Check-in löschen?", () => deleteMood(r.m.entry_date)) },
                  ]} />
                </li>
              ))}
            </ul>
            {rows.length > show && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setShow((s) => s + 30)}>Mehr anzeigen</Button>}
          </>
        )}
      </div>
      {editMood && (
        <ControlledFormDialog title={`Check-in vom ${formatDate(editMood.entry_date)}`} action={saveCheckin} onClose={() => setEditMood(null)}>
          {(s) => (
            <>
              <input type="hidden" name="entry_date" value={editMood.entry_date} />
              <Field label="Stimmung" htmlFor="em-m" error={fieldError(s, "mood")}>
                <Select id="em-m" name="mood" defaultValue={editMood.mood}>{MOODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</Select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <ScaleField name="energy" label="Energie" kind="energy" value={editMood.energy} />
                <ScaleField name="stress" label="Stress" kind="stress" value={editMood.stress} />
                <ScaleField name="sleep_quality" label="Schlaf" kind="sleep_quality" value={editMood.sleep_quality} />
              </div>
              <Field label="Gedanken" htmlFor="em-t"><Textarea id="em-t" name="thoughts" rows={3} defaultValue={editMood.thoughts ?? ""} /></Field>
              <SubmitButton className="w-full">Speichern</SubmitButton>
            </>
          )}
        </ControlledFormDialog>
      )}
    </Card>
  );
}
