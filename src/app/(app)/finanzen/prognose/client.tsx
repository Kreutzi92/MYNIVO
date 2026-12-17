"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, Info } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Field, Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCents, parseMoney } from "@/lib/money";
import { addDays, formatDate } from "@/lib/dates";
import type { ForecastEvent, ForecastPoint } from "@/lib/finance/engine";

const SERIES = [
  { key: "confirmed_cents", name: "Vorsichtig", desc: "nur sichere Ein- und Ausgaben", color: "var(--series-1)", dash: undefined },
  { key: "expected_cents", name: "Erwartet", desc: "+ bestätigte erwartete Einnahmen", color: "var(--series-2)", dash: undefined },
  { key: "optimistic_cents", name: "Optimistisch", desc: "+ alle offenen erwarteten Einnahmen", color: "var(--series-3)", dash: "5 4" },
] as const;
type Key = (typeof SERIES)[number]["key"];

const CERTAINTY = { certain: { label: "sicher", tone: "neutral" as const }, likely: { label: "wahrscheinlich", tone: "info" as const }, uncertain: { label: "unsicher", tone: "warning" as const } };

export function ForecastView({ days, horizons, today, startCents, points, events }: {
  days: number; horizons: number[]; today: string; startCents: number; points: ForecastPoint[]; events: ForecastEvent[];
}) {
  const router = useRouter();
  const [monthly, setMonthly] = useState("");
  const [once, setOnce] = useState("");
  const [onceDate, setOnceDate] = useState(addDays(today, 14));

  // Was-wäre-wenn: zusätzliche monatliche Ausgabe (ab heute, etwa alle 30 Tage) + einmalige Ausgabe
  const data = useMemo(() => {
    const m = parseMoney(monthly) ?? 0;
    const o = parseMoney(once) ?? 0;
    return points.map((p, i) => {
      const occurrences = Math.floor(i / 30.44) + 1; // erste Belastung heute, dann etwa monatlich
      const delta = -Math.abs(m) * (m ? occurrences : 0) - (o && p.date >= onceDate ? Math.abs(o) : 0);
      return { date: p.date, confirmed_cents: p.confirmed_cents + delta, expected_cents: p.expected_cents + delta, optimistic_cents: p.optimistic_cents + delta };
    });
  }, [points, monthly, once, onceDate]);
  const scenario = !!(parseMoney(monthly) || parseMoney(once));

  const low = data.reduce((min, p) => (p.confirmed_cents < min.confirmed_cents ? p : min), data[0]);
  const end = data[data.length - 1];
  const firstNegative = data.find((p) => p.confirmed_cents < 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Zeitraum"
          value={String(days)}
          onChange={(v) => router.replace(`/finanzen/prognose?tage=${v}`, { scroll: false })}
          options={horizons.map((h) => ({ value: String(h), label: h === 365 ? "1 Jahr" : `${h} Tage` }))}
        />
        <p className="text-[12px] text-muted">Start: liquider Kontostand heute {formatCents(startCents)}</p>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Kpi label="Ende (vorsichtig)" value={end.confirmed_cents} />
        <Kpi label="Tiefster Stand" value={low.confirmed_cents} sub={`am ${formatDate(low.date)}`} />
        <Kpi label="Ende (optimistisch)" value={end.optimistic_cents} />
      </div>

      {firstNegative && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl bg-danger-soft p-4 text-[14px] text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          Vorsichtig gerechnet wird dein Kontostand am {formatDate(firstNegative.date)} negativ. Prüfe Fixkosten oder plane einen Puffer ein.
        </p>
      )}

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>Verlauf{scenario && " (mit Szenario)"}</CardTitle>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-label="Legende">
            {SERIES.map((s) => (
              <li key={s.key} className="flex items-center gap-1.5" title={s.desc}>
                <svg width="18" height="6" aria-hidden><line x1="1" y1="3" x2="17" y2="3" stroke={s.color} strokeWidth="2" strokeDasharray={s.dash} strokeLinecap="round" /></svg>
                {s.name}
              </li>
            ))}
          </ul>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full" role="img" aria-label={`Prognose über ${days} Tage, vorsichtig von ${formatCents(data[0].confirmed_cents)} auf ${formatCents(end.confirmed_cents)}`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d).slice(0, 6)} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={32} />
                <YAxis tickFormatter={(v: number) => formatCents(v, "EUR", { compact: true })} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
                <ReferenceLine y={0} stroke="var(--muted)" strokeDasharray="2 3" />
                <Tooltip
                  cursor={{ stroke: "var(--muted)", strokeWidth: 1 }}
                  content={({ active, payload, label }) => active && payload?.length ? (
                    <div className="rounded-xl border border-line bg-card px-3 py-2 text-[12px] shadow-soft">
                      <p className="mb-1 font-medium">{formatDate(String(label))}</p>
                      {SERIES.map((s) => {
                        const v = payload[0].payload[s.key as Key] as number;
                        return <p key={s.key} className="flex items-center justify-between gap-4 num"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.name}</span><span className="text-fg">{formatCents(v)}</span></p>;
                      })}
                    </div>
                  ) : null}
                />
                {SERIES.map((s) => (
                  <Line key={s.key} type="stepAfter" dataKey={s.key} stroke={s.color} strokeWidth={2} strokeDasharray={s.dash} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className="mt-3 text-[12px]">
            <summary className="cursor-pointer text-muted">Als Tabelle anzeigen</summary>
            <div className="mt-2 max-h-64 overflow-auto">
              <table className="w-full num">
                <thead className="text-muted"><tr><th className="py-1 text-left font-medium">Datum</th>{SERIES.map((s) => <th key={s.key} className="py-1 text-right font-medium">{s.name}</th>)}</tr></thead>
                <tbody>{data.filter((_, i) => i % 7 === 0 || i === data.length - 1).map((p) => (
                  <tr key={p.date} className="border-t border-line"><td className="py-1">{formatDate(p.date)}</td>{SERIES.map((s) => <td key={s.key} className="py-1 text-right">{formatCents(p[s.key])}</td>)}</tr>
                ))}</tbody>
              </table>
            </div>
          </details>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Was wäre, wenn …</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <Field label="Zusätzliche monatliche Ausgabe" htmlFor="sc-m" hint="z. B. ein neues Abo oder eine höhere Miete"><Input id="sc-m" inputMode="decimal" className="num" placeholder="0,00" value={monthly} onChange={(e) => setMonthly(e.target.value)} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Einmalige Ausgabe" htmlFor="sc-o"><Input id="sc-o" inputMode="decimal" className="num" placeholder="0,00" value={once} onChange={(e) => setOnce(e.target.value)} /></Field>
              <Field label="Am" htmlFor="sc-d"><Input id="sc-d" type="date" value={onceDate} onChange={(e) => setOnceDate(e.target.value)} /></Field>
            </div>
            <p className="flex gap-2 text-[12px] text-muted"><Info className="mt-0.5 size-3.5 shrink-0" /> Szenarien werden nur angezeigt, nicht gespeichert.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Geplante Bewegungen</CardTitle></CardHeader>
          <CardContent className="max-h-80 divide-y divide-line overflow-auto p-0">
            {events.length === 0 && <p className="px-5 py-4 text-[13px] text-muted">Keine geplanten Bewegungen im Zeitraum.</p>}
            {events.map((e, i) => (
              <div key={i} className="flex items-center justify-between gap-3 px-5 py-2.5 text-[13px]">
                <div className="min-w-0"><p className="truncate">{e.label}</p><p className="text-[11px] text-muted">{formatDate(e.date)} · <Badge tone={CERTAINTY[e.certainty].tone}>{CERTAINTY[e.certainty].label}</Badge></p></div>
                <span className={`num font-medium ${e.amount_cents > 0 ? "text-success" : ""}`}>{formatCents(e.amount_cents, "EUR", { sign: true })}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <Card className="p-3 sm:p-5">
      <p className="text-[11px] text-muted sm:text-[12px]">{label}</p>
      <p className={`mt-1 text-[15px] font-semibold tracking-tight num sm:text-[22px] ${value < 0 ? "text-danger" : ""}`}>{formatCents(value)}</p>
      {sub && <p className="text-[11px] text-muted sm:text-[12px]">{sub}</p>}
    </Card>
  );
}
