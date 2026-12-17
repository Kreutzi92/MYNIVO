"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Archive, ArchiveRestore, Fuel, Pencil, Plus, Trash2, Wrench, Link2 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { addDays, formatDate } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import { averageConsumption, consumptionIntervals, costPerKm, currentOdometer, dueStatus, FUEL_LABEL, MAINT_LABEL, type FuelType } from "@/lib/vehicles";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { addFuel, addMaintenance, archiveVehicle, deleteFuel, deleteMaintenance, deleteVehicle, saveVehicle } from "./actions";

type Vehicle = {
  id: string; name: string; make: string | null; model: string | null; plate: string | null; fuel_type: string; initial_odometer_km: number;
  insurance_yearly_cents: number | null; tax_yearly_cents: number | null; hu_due: string | null; service_due: string | null; service_due_km: number | null; archived: boolean;
};
type Fuel = { id: string; filled_on: string; odometer_km: number; liters: number | null; kwh: number | null; total_cents: number; full_tank: boolean; transaction_id: string | null };
type Maint = { id: string; done_on: string; kind: keyof typeof MAINT_LABEL; odometer_km: number | null; cost_cents: number; note: string | null; next_due: string | null; transaction_id: string | null };
type Account = { id: string; name: string };

/** HU-Plakette gilt bis Monatsende. */
function huEndOfMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return `${ym}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`;
}

const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function VehicleFields({ v, s, scope }: { v?: Vehicle; s: ActionResult | null; scope: "me" | "family" }) {
  return (
    <>
      {v && <input type="hidden" name="id" value={v.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name" htmlFor="v-n" error={fieldError(s, "name")}><Input id="v-n" name="name" defaultValue={v?.name} required placeholder="Familienauto" /></Field>
        <Field label="Antrieb" htmlFor="v-f"><Select id="v-f" name="fuel_type" defaultValue={v?.fuel_type ?? "petrol"}>{Object.entries(FUEL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Marke" htmlFor="v-m"><Input id="v-m" name="make" defaultValue={v?.make ?? ""} /></Field>
        <Field label="Modell" htmlFor="v-mo"><Input id="v-mo" name="model" defaultValue={v?.model ?? ""} /></Field>
        <Field label="Kennzeichen" htmlFor="v-p"><Input id="v-p" name="plate" defaultValue={v?.plate ?? ""} className="uppercase" /></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="km-Stand (Start)" htmlFor="v-o" error={fieldError(s, "initial_odometer_km")}><Input id="v-o" name="initial_odometer_km" inputMode="numeric" className="num" defaultValue={v?.initial_odometer_km ?? ""} /></Field>
        <Field label="Versicherung/Jahr" htmlFor="v-i" error={fieldError(s, "insurance")}><Input id="v-i" name="insurance" inputMode="decimal" className="num" defaultValue={v ? centsToInput(v.insurance_yearly_cents) : ""} /></Field>
        <Field label="Steuer/Jahr" htmlFor="v-t" error={fieldError(s, "tax")}><Input id="v-t" name="tax" inputMode="decimal" className="num" defaultValue={v ? centsToInput(v.tax_yearly_cents) : ""} /></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="HU fällig (Monat)" htmlFor="v-h"><Input id="v-h" type="month" defaultValue={v?.hu_due?.slice(0, 7) ?? ""} onChange={(e) => { const h = e.currentTarget.form?.elements.namedItem("hu_due") as HTMLInputElement | null; if (h) h.value = e.target.value ? huEndOfMonth(e.target.value) : ""; }} /></Field>
        <input type="hidden" name="hu_due" defaultValue={v?.hu_due ?? ""} />
        <Field label="Service fällig" htmlFor="v-s"><Input id="v-s" type="date" name="service_due" defaultValue={v?.service_due ?? ""} /></Field>
        <Field label="… oder bei km" htmlFor="v-sk"><Input id="v-sk" name="service_due_km" inputMode="numeric" className="num" defaultValue={v?.service_due_km ?? ""} /></Field>
      </div>
      {!v && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function VehicleDialog({ scope }: { scope: "me" | "family" }) {
  return (
    <FormDialog title="Fahrzeug hinzufügen" action={saveVehicle} openParam="fahrzeug" wide trigger={<Button size="sm"><Plus /> Fahrzeug</Button>}>
      {(s) => <VehicleFields s={s} scope={scope} />}
    </FormDialog>
  );
}

function AccountSelect({ accounts }: { accounts: Account[] }) {
  if (!accounts.length) return null;
  return (
    <Field label="In Finanzen buchen" htmlFor="acc" hint="Optional – wird genau einmal als Ausgabe (Mobilität) gebucht.">
      <Select id="acc" name="account_id" defaultValue=""><option value="">Nicht buchen</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
    </Field>
  );
}

export function VehicleDetail({ v, today, canWrite, scope, accounts, fuel, maintenance }: {
  v: Vehicle; today: string; canWrite: boolean; scope: "me" | "family"; accounts: Account[]; fuel: Fuel[]; maintenance: Maint[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"fuel" | "maint">("fuel");
  const [edit, setEdit] = useState(false);
  const [fuelKey, setFuelKey] = useState(newKey);
  const [maintKey, setMaintKey] = useState(newKey);
  const [pending, run] = useRun();
  const del = useDelete();
  const electric = v.fuel_type === "electric";
  const unit = electric ? "kwh" : "l";
  const unitLabel = electric ? "kWh" : "l";
  const odo = currentOdometer(v.initial_odometer_km, [...fuel.map((f) => f.odometer_km), ...maintenance.map((m) => m.odometer_km)]);
  const avg = averageConsumption(fuel, unit);
  const intervals = useMemo(() => consumptionIntervals(fuel, unit), [fuel, unit]);
  const yearFrom = addDays(today, -364);
  const odoYearAgo = useMemo(() => {
    const before = fuel.filter((f) => f.filled_on <= yearFrom).map((f) => f.odometer_km);
    const after = fuel.filter((f) => f.filled_on > yearFrom).map((f) => f.odometer_km);
    return before.length ? Math.max(...before) : after.length ? Math.min(...after) : odo;
  }, [fuel, yearFrom, odo]);
  const cost = costPerKm({ from: yearFrom, to: today, fuel, maintenance: maintenance.map((m) => ({ done_on: m.done_on, cost_cents: m.cost_cents })), yearlyFixedCents: (v.insurance_yearly_cents ?? 0) + (v.tax_yearly_cents ?? 0), kmDriven: odo - odoYearAgo });
  const lastFuel = [...fuel].sort((a, b) => b.odometer_km - a.odometer_km)[0];
  const hu = dueStatus(v.hu_due, today);
  const service = dueStatus(v.service_due, today);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Badge>{FUEL_LABEL[v.fuel_type as FuelType]}</Badge>
          {v.hu_due && <Badge tone={hu === "overdue" ? "danger" : hu === "soon" ? "warning" : "neutral"}>HU {new Date(`${v.hu_due}T12:00:00Z`).toLocaleDateString("de-DE", { month: "2-digit", year: "numeric", timeZone: "UTC" })}</Badge>}
          {v.service_due && <Badge tone={service === "overdue" ? "danger" : service === "soon" ? "warning" : "neutral"}>Service {formatDate(v.service_due)}</Badge>}
          {v.service_due_km && <Badge tone={odo >= v.service_due_km ? "danger" : odo >= v.service_due_km - 1000 ? "warning" : "neutral"}>Service bei {v.service_due_km.toLocaleString("de-DE")} km</Badge>}
        </div>
        {canWrite && (
          <RowMenu label={`Aktionen für ${v.name}`} items={[
            { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
            v.archived ? { icon: <ArchiveRestore />, text: "Reaktivieren", onSelect: () => run(archiveVehicle(v.id, false)) } : { icon: <Archive />, text: "Archivieren (verkauft)", onSelect: () => run(archiveVehicle(v.id, true)) },
            { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`${v.name} mit allen Tankungen und Werkstattbesuchen löschen? Gebuchte Ausgaben bleiben in den Finanzen.`, async () => { const r = await deleteVehicle(v.id); if (r.ok) router.push("/fahrzeuge"); return r; }) },
          ]} />
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Kilometerstand" value={`${odo.toLocaleString("de-DE")} km`} />
        <Kpi label="Ø Verbrauch" value={avg !== null ? `${avg.toLocaleString("de-DE", { maximumFractionDigits: 1 })} ${unitLabel}/100 km` : "–"} sub={avg === null ? "ab 2 Volltankungen" : undefined} />
        <Kpi label="Kosten 12 Monate" value={cost ? formatCents(cost.total) : "–"} sub={cost ? `Kraftstoff ${formatCents(cost.fuel)} · Werkstatt ${formatCents(cost.maint)} · fix ${formatCents(cost.fixed)}` : "noch keine Strecke"} />
        <Kpi label="Kosten pro km" value={cost ? `${(cost.perKmCents / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "–"} sub={cost ? `${(odo - odoYearAgo).toLocaleString("de-DE")} km gefahren` : undefined} />
      </div>

      {intervals.length > 1 && (
        <Card>
          <CardHeader><CardTitle>Verbrauch je Tankintervall</CardTitle></CardHeader>
          <div className="h-48 px-3 pb-4 sm:px-5" role="img" aria-label="Verbrauch pro Tankintervall">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={intervals.slice(-20).map((i) => ({ date: i.to, v: Math.round(i.per100 * 10) / 10 }))} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="date" tickFormatter={(d: string) => formatDate(d).slice(0, 6)} tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--muted)", fontSize: 11 }} axisLine={false} tickLine={false} width={36} />
                <Tooltip cursor={{ fill: "var(--field)" }} contentStyle={{ background: "var(--card)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 12 }}
                  labelFormatter={(d) => `bis ${formatDate(String(d))}`} formatter={(x) => [`${Number(x).toLocaleString("de-DE")} ${unitLabel}/100 km`, "Verbrauch"]} />
                <Bar dataKey="v" fill="var(--series-1)" radius={[6, 6, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Einträge" value={tab} onChange={setTab} options={[{ value: "fuel", label: electric ? "Laden" : "Tanken" }, { value: "maint", label: "Werkstatt" }]} />
        {canWrite && (tab === "fuel" ? (
          <FormDialog title={electric ? "Ladevorgang erfassen" : "Tankung erfassen"} action={addFuel} openParam="tanken" onDone={() => setFuelKey(newKey())}
            trigger={<Button size="sm"><Fuel /> {electric ? "Laden" : "Tanken"}</Button>}>
            {(s) => (
              <>
                <input type="hidden" name="vehicle_id" value={v.id} />
                <input type="hidden" name="key" value={fuelKey} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Datum" htmlFor="f-d"><Input id="f-d" type="date" name="filled_on" defaultValue={today} max={today} required /></Field>
                  <Field label="Kilometerstand" htmlFor="f-o" error={fieldError(s, "odometer_km")} hint={lastFuel ? `zuletzt ${lastFuel.odometer_km.toLocaleString("de-DE")} km` : undefined}><Input id="f-o" name="odometer_km" inputMode="numeric" className="num" required /></Field>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={electric ? "Menge (kWh)" : "Menge (Liter)"} htmlFor="f-l" error={fieldError(s, "liters")}><Input id="f-l" name={electric ? "kwh" : "liters"} inputMode="decimal" className="num" required /></Field>
                  <Field label="Betrag" htmlFor="f-t" error={fieldError(s, "total")}><Input id="f-t" name="total" inputMode="decimal" className="num" required placeholder="0,00" /></Field>
                </div>
                <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" name="full_tank" defaultChecked className="size-4 accent-[var(--primary)]" /> {electric ? "Vollständig geladen" : "Vollgetankt"} <span className="text-[12px] text-muted">(für die Verbrauchsberechnung)</span></label>
                <AccountSelect accounts={accounts} />
                <SubmitButton className="w-full">Speichern</SubmitButton>
              </>
            )}
          </FormDialog>
        ) : (
          <FormDialog title="Werkstatt & Wartung" action={addMaintenance} onDone={() => setMaintKey(newKey())} trigger={<Button size="sm"><Wrench /> Eintrag</Button>}>
            {(s) => (
              <>
                <input type="hidden" name="vehicle_id" value={v.id} />
                <input type="hidden" name="key" value={maintKey} />
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Art" htmlFor="m-k"><Select id="m-k" name="kind" defaultValue="inspection">{Object.entries(MAINT_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
                  <Field label="Datum" htmlFor="m-d"><Input id="m-d" type="date" name="done_on" defaultValue={today} required /></Field>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <Field label="km-Stand" htmlFor="m-o"><Input id="m-o" name="odometer_km" inputMode="numeric" className="num" /></Field>
                  <Field label="Kosten" htmlFor="m-c" error={fieldError(s, "cost")}><Input id="m-c" name="cost" inputMode="decimal" className="num" placeholder="0,00" /></Field>
                  <Field label="Nächste Fälligkeit" htmlFor="m-n"><Input id="m-n" type="date" name="next_due" /></Field>
                </div>
                <Field label="Notiz" htmlFor="m-x"><Textarea id="m-x" name="note" rows={2} placeholder="z. B. Bremsbeläge vorne" /></Field>
                <AccountSelect accounts={accounts} />
                <SubmitButton className="w-full">Speichern</SubmitButton>
              </>
            )}
          </FormDialog>
        ))}
      </div>

      <Card className="px-5 py-2">
        {tab === "fuel" ? (!fuel.length ? <EmptyState icon={Fuel} title="Noch keine Tankungen" text="Ab zwei Volltankungen berechnet MYNIVO den Verbrauch." /> : (
          <ul className="divide-y divide-line">
            {fuel.map((f) => {
              const amount = f.liters ?? f.kwh ?? 0;
              return (
                <li key={f.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] num">{formatDate(f.filled_on)} · {f.odometer_km.toLocaleString("de-DE")} km {!f.full_tank && <Badge>Teil</Badge>}</p>
                    <p className="text-[12px] text-muted num">{amount.toLocaleString("de-DE")} {unitLabel} · {formatCents(Math.round(f.total_cents / (amount || 1)))}/{unitLabel}
                      {f.transaction_id && <span className="ml-1 inline-flex items-center gap-0.5"><Link2 className="size-3" /> gebucht</span>}</p>
                  </div>
                  <span className="font-medium num">{formatCents(f.total_cents)}</span>
                  {canWrite && <Button size="iconSm" variant="ghost" disabled={pending} aria-label={`Tankung vom ${formatDate(f.filled_on)} löschen`} onClick={() => del("Tankung löschen?", () => deleteFuel(f.id))}><Trash2 /></Button>}
                </li>
              );
            })}
          </ul>
        )) : (!maintenance.length ? <EmptyState icon={Wrench} title="Noch keine Werkstattbesuche" text="Inspektion, HU, Reifenwechsel – mit nächster Fälligkeit." /> : (
          <ul className="divide-y divide-line">
            {maintenance.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px]">{MAINT_LABEL[m.kind]} <span className="text-muted num">· {formatDate(m.done_on)}{m.odometer_km !== null ? ` · ${m.odometer_km.toLocaleString("de-DE")} km` : ""}</span></p>
                  <p className={cn("truncate text-[12px] text-muted")}>{[m.note, m.next_due ? `nächste: ${formatDate(m.next_due)}` : null, m.transaction_id ? "gebucht" : null].filter(Boolean).join(" · ") || "\u00a0"}</p>
                </div>
                <span className="font-medium num">{formatCents(m.cost_cents)}</span>
                {canWrite && <Button size="iconSm" variant="ghost" disabled={pending} aria-label={`${MAINT_LABEL[m.kind]} vom ${formatDate(m.done_on)} löschen`} onClick={() => del("Eintrag löschen?", () => deleteMaintenance(m.id))}><Trash2 /></Button>}
              </li>
            ))}
          </ul>
        ))}
      </Card>

      {edit && <ControlledFormDialog title="Fahrzeug bearbeiten" action={saveVehicle} onClose={() => setEdit(false)} wide>{(s) => <VehicleFields v={v} s={s} scope={scope} />}</ControlledFormDialog>}
    </div>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card className="p-4">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-1 text-[18px] font-semibold tracking-tight num">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted">{sub}</p>}
    </Card>
  );
}
