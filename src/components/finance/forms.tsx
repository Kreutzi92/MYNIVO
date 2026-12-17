"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2, Check, CircleDollarSign, Archive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { notify, RowMenu, useDelete } from "@/components/forms/row-actions";
import { centsToInput, formatCents, parseMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { noticeLabel } from "@/lib/finance/contracts";
import { EI_STATUS_LABEL, EI_TYPE_LABEL, FREQ_LABEL, OBLIGATION_LABEL } from "@/lib/labels";
import type { ActionResult } from "@/lib/server/actions";
import {
  saveRecurring, deleteRecurring, payObligation, saveBudget, deleteBudget, saveExpected, receiveExpected, deleteExpected,
  saveDebt, addDebtPayment, closeDebt, saveSavingsGoal, deleteSavingsGoal,
} from "@/app/(app)/finanzen/actions";

type S = ActionResult | null;
type Opt = { id: string; name: string };
type Cat = { id: string; name: string; kind: string; parent_id: string | null };
type Scope = "me" | "family";

function CategorySelect({ categories, kind, value, name = "category_id" }: { categories: Cat[]; kind?: "expense" | "income"; value?: string | null; name?: string }) {
  const list = categories.filter((c) => !kind || c.kind === kind).sort((a, b) => a.name.localeCompare(b.name, "de"));
  return (
    <Select id={name} name={name} defaultValue={value ?? ""}>
      <option value="">Ohne Kategorie</option>
      {list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </Select>
  );
}

// ---------------------------------------------------------------------------
// Fixkosten / wiederkehrende Buchungen
// ---------------------------------------------------------------------------
export type RecurringRow = {
  id: string; name: string; kind: string; amount_cents: number; account_id: string; category_id: string | null; obligation_type: string;
  frequency: string; interval_count: number; start_date: string; end_date: string | null; is_certain: boolean; notice_period: string | null;
  contract_end: string | null; note: string | null; vehicle_id?: string | null; notice_months?: number | null;
};
type VehicleOpt = { id: string; name: string };
/** Vorbelegung für neue Verträge, z. B. „Kfz-Versicherung“ direkt am Fahrzeug */
export type RecurringPreset = Partial<Pick<RecurringRow, "name" | "obligation_type" | "frequency" | "amount_cents" | "contract_end" | "notice_months" | "vehicle_id" | "start_date">>;

/** Schnellvorlagen: ein Tipp setzt Typ, Bezeichnung und Rhythmus. */
const RECURRING_PRESETS: { label: string; type: string; frequency?: string; kind?: "income" }[] = [
  { label: "Miete", type: "rent" }, { label: "Strom", type: "electricity" }, { label: "Gas", type: "gas" },
  { label: "Internet", type: "internet" }, { label: "Handy", type: "mobile" }, { label: "Streaming", type: "streaming" },
  { label: "Musik-Abo", type: "subscription" }, { label: "Fitnessstudio", type: "membership" },
  { label: "Versicherung", type: "insurance", frequency: "yearly" }, { label: "Auto", type: "vehicle" },
  { label: "Kredit", type: "loan" }, { label: "Gehalt", type: "salary", kind: "income" }, { label: "Kindergeld", type: "child_benefit", kind: "income" },
];
const PER_YEAR_F: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 };

function RecurringFields({ r, accounts, categories, today, s, vehicles = [], preset }: { r?: RecurringRow; accounts: Opt[]; categories: Cat[]; today: string; s: S; vehicles?: VehicleOpt[]; preset?: RecurringPreset }) {
  const [kind, setKind] = useState<"expense" | "income">((r?.kind as "expense" | "income") ?? (preset?.amount_cents && preset.amount_cents > 0 ? "income" : "expense"));
  const [type, setType] = useState(r?.obligation_type ?? preset?.obligation_type ?? "custom");
  const [name, setName] = useState(r?.name ?? preset?.name ?? "");
  const [amount, setAmount] = useState(r ? centsToInput(Math.abs(r.amount_cents)) : preset?.amount_cents ? centsToInput(Math.abs(preset.amount_cents)) : "");
  const [freq, setFreq] = useState(r?.frequency ?? preset?.frequency ?? "monthly");
  const vehicleId = r?.vehicle_id ?? preset?.vehicle_id ?? "";
  const notice = r?.notice_months ?? preset?.notice_months ?? null;
  const contractEnd = r?.contract_end ?? preset?.contract_end ?? "";
  const [every, setEvery] = useState(String(r?.interval_count ?? 1));
  const cents = parseMoney(amount) ?? 0;
  const yearly = Math.round((cents * (PER_YEAR_F[freq] ?? 12)) / Math.max(1, Number(every) || 1));
  const pick = (x: (typeof RECURRING_PRESETS)[number]) => {
    setType(x.type); setKind(x.kind ?? "expense"); if (x.frequency) setFreq(x.frequency);
    if (!name || RECURRING_PRESETS.some((p) => p.label === name)) setName(x.label);
  };
  return (
    <>
      {r && <input type="hidden" name="id" value={r.id} />}
      {!r && !preset && (
        <div>
          <p className="mb-1.5 text-[12.5px] font-medium text-muted">Schnell wählen</p>
          <div className="flex flex-wrap gap-1.5">
            {RECURRING_PRESETS.map((x) => (
              <button key={x.label} type="button" onClick={() => pick(x)} aria-pressed={type === x.type && name === x.label}
                className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition active:scale-95 ${type === x.type && name === x.label ? "bg-primary text-primary-fg" : "bg-field text-fg"}`}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
      )}
      <Field label="Bezeichnung" htmlFor="rn" error={fieldError(s, "name")}><Input id="rn" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Netflix, Miete, Haftpflicht" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag" htmlFor="ra" error={fieldError(s, "amount")}><Input id="ra" name="amount" inputMode="decimal" className="num" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" required /></Field>
        <Field label="Rhythmus" htmlFor="rf"><Select id="rf" name="frequency" value={freq} onChange={(e) => setFreq(e.target.value)}>{Object.entries(FREQ_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      </div>
      {cents > 0 && (
        <p className="-mt-1 rounded-xl bg-primary-soft px-3 py-2 text-[13px] text-primary num">
          ≈ <strong>{formatCents(Math.round(yearly / 12))}</strong> pro Monat · <strong>{formatCents(yearly)}</strong> pro Jahr
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="rk"><Select id="rk" name="kind" value={kind} onChange={(e) => setKind(e.target.value as "expense")}><option value="expense">Ausgabe</option><option value="income">Einnahme</option></Select></Field>
        <Field label="Typ" htmlFor="ro"><Select id="ro" name="obligation_type" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(OBLIGATION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Konto" htmlFor="racc" error={fieldError(s, "account_id")}>
          <Select id="racc" name="account_id" defaultValue={r?.account_id ?? accounts[0]?.id}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
        </Field>
        <Field label={r ? "Fällig ab" : "Nächste Abbuchung"} htmlFor="rs" error={fieldError(s, "start_date")} hint={r ? undefined : "nicht Vertragsbeginn"}><Input id="rs" type="date" name="start_date" defaultValue={r?.start_date ?? preset?.start_date ?? today} required /></Field>
      </div>
      <details className="rounded-2xl bg-field/60 px-3.5 py-2.5" open={!!(notice != null || contractEnd || r?.end_date || (r?.interval_count ?? 1) > 1 || vehicleId)}>
        <summary className="cursor-pointer text-[13.5px] font-medium">Vertrag & mehr <span className="font-normal text-muted">– Kündigungsfrist, Vertragsende, Fahrzeug</span></summary>
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vertrag endet am" htmlFor="rce" hint="verlängert sich sonst jährlich"><Input id="rce" type="date" name="contract_end" defaultValue={contractEnd} /></Field>
            <Field label="Kündigungsfrist" htmlFor="rnm" hint="erinnert 30 Tage vorher">
              <Select id="rnm" name="notice_months" defaultValue={notice == null ? "" : String(notice)}>
                <option value="">keine / unbekannt</option>
                {[0, 1, 2, 3, 6, 12, 24].map((m) => <option key={m} value={m}>{noticeLabel(m)}</option>)}
              </Select>
            </Field>
          </div>
          {vehicles.length > 0 && (
            <Field label="Gehört zu Fahrzeug" htmlFor="rveh" hint="zählt dann in die Fahrzeugkosten">
              <Select id="rveh" name="vehicle_id" defaultValue={vehicleId}>
                <option value="">kein Fahrzeug</option>
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Select>
            </Field>
          )}
          {vehicles.length === 0 && vehicleId && <input type="hidden" name="vehicle_id" value={vehicleId} />}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Alle … (Rhythmus)" htmlFor="ri" hint="2 = z. B. alle 2 Monate"><Input id="ri" name="interval_count" type="number" min={1} max={24} value={every} onChange={(e) => setEvery(e.target.value)} /></Field>
            <Field label="Läuft bis" htmlFor="re" hint="optional"><Input id="re" type="date" name="end_date" defaultValue={r?.end_date ?? ""} /></Field>
          </div>
          <Field label="Kategorie" htmlFor="category_id"><CategorySelect categories={categories} kind={kind} value={r?.category_id} /></Field>
          <label className="flex items-center gap-3 text-[14px]">
            <input type="checkbox" name="is_certain" defaultChecked={r?.is_certain ?? true} className="size-4 accent-[var(--primary)]" />
            Sicher (zählt in der vorsichtigen Prognose)
          </label>
          <Field label="Notiz" htmlFor="rnote"><Textarea id="rnote" name="note" rows={2} defaultValue={r?.note ?? ""} /></Field>
        </div>
      </details>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function RecurringDialog({ trigger, title, description, openParam = "fixkosten", ...p }: {
  accounts: Opt[]; categories: Cat[]; today: string; vehicles?: VehicleOpt[]; preset?: RecurringPreset;
  trigger?: React.ReactNode; title?: string; description?: string; openParam?: string | null;
}) {
  if (!p.accounts.length) return null;
  return (
    <FormDialog title={title ?? "Fixkosten oder Abo eintragen"} description={description ?? "Miete, Strom, Streaming, Versicherung … – die App rechnet alles auf Monat und Jahr um."}
      action={saveRecurring} openParam={openParam ?? undefined} trigger={trigger ?? <Button size="sm"><Plus /> Eintragen</Button>}>
      {(s) => <RecurringFields {...p} s={s} />}
    </FormDialog>
  );
}

export function RecurringActions({ r, ...p }: { r: RecurringRow; accounts: Opt[]; categories: Cat[]; today: string; vehicles?: VehicleOpt[] }) {
  const [edit, setEdit] = useState(false);
  const del = useDelete();
  return (
    <>
      <RowMenu label={`Aktionen für ${r.name}`} items={[
        { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
        { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Fixkosten löschen? Bereits gebuchte Zahlungen bleiben erhalten.", () => deleteRecurring(r.id)) },
      ]} />
      {edit && <ControlledFormDialog title="Fixkosten bearbeiten" action={saveRecurring} onClose={() => setEdit(false)}>{(s) => <RecurringFields r={r} {...p} s={s} />}</ControlledFormDialog>}
    </>
  );
}

/** Bezahlen einer Fälligkeit – voll oder teilweise, genau einmal (Idempotenzschlüssel pro Dialog). */
export function PayObligation({ o, today }: { o: { recurring_id: string; name: string; due_date: string; amount_cents: number }; today: string }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(centsToInput(Math.abs(o.amount_cents)));
  const [date, setDate] = useState(today);
  const [key, setKey] = useState("");
  const [pending, start] = useTransition();
  const income = o.amount_cents > 0;
  const submit = () => {
    const cents = parseMoney(amount);
    if (!cents || cents <= 0) return toast.error("Bitte einen gültigen Betrag eingeben.");
    if (cents > Math.abs(o.amount_cents)) return toast.error("Der Betrag ist höher als der offene Rest.");
    start(async () => {
      const r = await payObligation({ recurring_id: o.recurring_id, due_date: o.due_date, amount_cents: cents, booked_on: date, idempotency_key: key });
      notify(r.ok ? { ok: true, message: income ? "Eingang gebucht." : "Zahlung gebucht." } : r);
      if (r.ok) setOpen(false);
    });
  };
  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => { setKey(crypto.randomUUID()); setOpen(true); }}>
        <Check /> {income ? "Erhalten" : "Bezahlt"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={`${o.name} · ${formatDate(o.due_date)}`} description={`Offen: ${formatCents(Math.abs(o.amount_cents))}. Teilzahlungen sind möglich.`}>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Betrag" htmlFor="pay-amt"><Input id="pay-amt" inputMode="decimal" className="num" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <Field label="Gebucht am" htmlFor="pay-date"><Input id="pay-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
            </div>
            <Button className="w-full" onClick={submit} disabled={pending}>{income ? "Eingang buchen" : "Zahlung buchen"}</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------
export type BudgetRow = { id: string; name: string; category_id: string | null; period: string; start_date: string | null; end_date: string | null; amount_cents: number; reserve_in_free_money: boolean };

function BudgetFields({ b, categories, scope, s }: { b?: BudgetRow; categories: Cat[]; scope: Scope; s: S }) {
  const [period, setPeriod] = useState(b?.period ?? "monthly");
  return (
    <>
      {b && <input type="hidden" name="id" value={b.id} />}
      <Field label="Name" htmlFor="bn" error={fieldError(s, "name")}><Input id="bn" name="name" defaultValue={b?.name} placeholder="z. B. Lebensmittel" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Betrag" htmlFor="ba" error={fieldError(s, "amount")}><Input id="ba" name="amount" inputMode="decimal" className="num" defaultValue={b ? centsToInput(b.amount_cents) : ""} placeholder="0,00" required /></Field>
        <Field label="Zeitraum" htmlFor="bp"><Select id="bp" name="period" value={period} onChange={(e) => setPeriod(e.target.value)}><option value="weekly">Woche</option><option value="monthly">Finanzmonat</option><option value="yearly">Jahr</option><option value="custom">Eigener Zeitraum</option></Select></Field>
      </div>
      {period === "custom" && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Von" htmlFor="bs"><Input id="bs" type="date" name="start_date" defaultValue={b?.start_date ?? ""} required /></Field>
          <Field label="Bis" htmlFor="be" error={fieldError(s, "end_date")}><Input id="be" type="date" name="end_date" defaultValue={b?.end_date ?? ""} required /></Field>
        </div>
      )}
      <Field label="Kategorie" htmlFor="category_id" hint="Ohne Kategorie zählen alle Ausgaben."><CategorySelect categories={categories} kind="expense" value={b?.category_id} /></Field>
      <label className="flex items-center gap-3 text-[14px]">
        <input type="checkbox" name="reserve_in_free_money" defaultChecked={b?.reserve_in_free_money ?? false} className="size-4 accent-[var(--primary)]" />
        Restbudget vom frei verfügbaren Geld zurückhalten
      </label>
      {!b && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function BudgetDialog(p: { categories: Cat[]; scope: Scope }) {
  return (
    <FormDialog title="Neues Budget" description="Warnungen bei 75 %, 90 % und 100 %" action={saveBudget} openParam="budget" trigger={<Button size="sm"><Plus /> Budget</Button>}>
      {(s) => <BudgetFields {...p} s={s} />}
    </FormDialog>
  );
}

export function BudgetActions({ b, ...p }: { b: BudgetRow; categories: Cat[]; scope: Scope }) {
  const [edit, setEdit] = useState(false);
  const del = useDelete();
  return (
    <>
      <RowMenu label={`Aktionen für ${b.name}`} items={[
        { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
        { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Budget löschen? Buchungen bleiben erhalten.", () => deleteBudget(b.id)) },
      ]} />
      {edit && <ControlledFormDialog title="Budget bearbeiten" action={saveBudget} onClose={() => setEdit(false)}>{(s) => <BudgetFields b={b} {...p} s={s} />}</ControlledFormDialog>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Erwartete Einnahmen
// ---------------------------------------------------------------------------
export type ExpectedRow = { id: string; title: string; income_type: string; amount_cents: number; received_cents: number; expected_on: string; status: string; note: string | null };

function ExpectedFields({ e, today, s }: { e?: ExpectedRow; today: string; s: S }) {
  const editable = Object.entries(EI_STATUS_LABEL).filter(([k]) => !["received", "partially_received"].includes(k) || k === e?.status);
  return (
    <>
      {e && <input type="hidden" name="id" value={e.id} />}
      <Field label="Bezeichnung" htmlFor="et" error={fieldError(s, "title")}><Input id="et" name="title" defaultValue={e?.title} placeholder="z. B. Steuererstattung 2026" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="ety"><Select id="ety" name="income_type" defaultValue={e?.income_type ?? "other"}>{Object.entries(EI_TYPE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Status" htmlFor="est" error={fieldError(s, "status")}><Select id="est" name="status" defaultValue={e?.status ?? "planned"}>{editable.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Erwarteter Betrag" htmlFor="ea" error={fieldError(s, "amount")}><Input id="ea" name="amount" inputMode="decimal" className="num" defaultValue={e ? centsToInput(e.amount_cents) : ""} placeholder="0,00" required /></Field>
        <Field label="Erwartet am" htmlFor="eo"><Input id="eo" type="date" name="expected_on" defaultValue={e?.expected_on ?? today} required /></Field>
      </div>
      <Field label="Notiz" htmlFor="en"><Textarea id="en" name="note" rows={2} defaultValue={e?.note ?? ""} /></Field>
      <p className="rounded-xl bg-field px-3 py-2 text-[12px] text-muted">Erwartete Einnahmen zählen erst nach dem Verbuchen zum verfügbaren Geld.</p>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function ExpectedDialog({ today }: { today: string }) {
  return (
    <FormDialog title="Erwartete Einnahme" action={saveExpected} openParam="erwartet" trigger={<Button size="sm"><Plus /> Erwartete Einnahme</Button>}>
      {(s) => <ExpectedFields today={today} s={s} />}
    </FormDialog>
  );
}

export function ExpectedActions({ e, accounts, today }: { e: ExpectedRow; accounts: Opt[]; today: string }) {
  const [edit, setEdit] = useState(false);
  const [receive, setReceive] = useState<string | null>(null);
  const del = useDelete();
  const open = !["received", "rejected"].includes(e.status);
  return (
    <>
      <div className="flex items-center gap-1">
        {open && accounts.length > 0 && <Button size="sm" variant="secondary" onClick={() => setReceive(crypto.randomUUID())}><CircleDollarSign /> Eingang</Button>}
        <RowMenu label={`Aktionen für ${e.title}`} items={[
          ...(e.status !== "received" ? [{ icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) }] : []),
          { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Eintrag löschen? Bereits verbuchte Eingänge bleiben als Buchung erhalten.", () => deleteExpected(e.id)) },
        ]} />
      </div>
      {edit && <ControlledFormDialog title="Erwartete Einnahme bearbeiten" action={saveExpected} onClose={() => setEdit(false)}>{(s) => <ExpectedFields e={e} today={today} s={s} />}</ControlledFormDialog>}
      {receive && <ReceiveDialog e={e} accounts={accounts} today={today} idemKey={receive} onClose={() => setReceive(null)} />}
    </>
  );
}

function ReceiveDialog({ e, accounts, today, idemKey, onClose }: { e: ExpectedRow; accounts: Opt[]; today: string; idemKey: string; onClose: () => void }) {
  const rest = e.amount_cents - e.received_cents;
  const [amount, setAmount] = useState(centsToInput(rest));
  const [account, setAccount] = useState(accounts[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [pending, start] = useTransition();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Eingang verbuchen" description={`${e.title} · offen ${formatCents(rest)}`}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Eingegangen" htmlFor="rv-a" hint="Teilbeträge möglich"><Input id="rv-a" inputMode="decimal" className="num" value={amount} onChange={(ev) => setAmount(ev.target.value)} /></Field>
            <Field label="Am" htmlFor="rv-d"><Input id="rv-d" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></Field>
          </div>
          <Field label="Auf Konto" htmlFor="rv-acc"><Select id="rv-acc" value={account} onChange={(ev) => setAccount(ev.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Button className="w-full" disabled={pending} onClick={() => start(async () => {
            const r = await receiveExpected({ id: e.id, amount, account_id: account, booked_on: date, key: idemKey });
            notify(r);
            if (r.ok) onClose();
          })}>Verbuchen</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Schulden
// ---------------------------------------------------------------------------
export type DebtRow = { id: string; creditor: string; original_cents: number; interest_rate: number; monthly_rate_cents: number; start_date: string; next_due_date: string | null; note: string | null };

function DebtFields({ d, today, s }: { d?: DebtRow; today: string; s: S }) {
  return (
    <>
      {d && <input type="hidden" name="id" value={d.id} />}
      <Field label="Gläubiger" htmlFor="dc" error={fieldError(s, "creditor")}><Input id="dc" name="creditor" defaultValue={d?.creditor} placeholder="z. B. Autokredit Bank" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ursprungsbetrag" htmlFor="do" error={fieldError(s, "original")}><Input id="do" name="original" inputMode="decimal" className="num" defaultValue={d ? centsToInput(d.original_cents) : ""} required /></Field>
        <Field label="Zinssatz p. a. (%)" htmlFor="di" error={fieldError(s, "interest_rate")}><Input id="di" name="interest_rate" inputMode="decimal" className="num" defaultValue={d ? String(d.interest_rate).replace(".", ",") : "0"} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Monatliche Rate" htmlFor="dm"><Input id="dm" name="monthly_rate" inputMode="decimal" className="num" defaultValue={d ? centsToInput(d.monthly_rate_cents) : ""} /></Field>
        <Field label="Beginn" htmlFor="ds"><Input id="ds" type="date" name="start_date" defaultValue={d?.start_date ?? today} required /></Field>
      </div>
      <Field label="Nächste Fälligkeit" htmlFor="dn" hint="optional"><Input id="dn" type="date" name="next_due_date" defaultValue={d?.next_due_date ?? ""} /></Field>
      <Field label="Notiz" htmlFor="dno"><Textarea id="dno" name="note" rows={2} defaultValue={d?.note ?? ""} /></Field>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function DebtDialog({ today }: { today: string }) {
  return (
    <FormDialog title="Neue Schuld" action={saveDebt} openParam="schuld" trigger={<Button size="sm"><Plus /> Schuld</Button>}>
      {(s) => <DebtFields today={today} s={s} />}
    </FormDialog>
  );
}

export function DebtActions({ d, accounts, today }: { d: DebtRow; accounts: Opt[]; today: string }) {
  const [edit, setEdit] = useState(false);
  const [pay, setPay] = useState(false);
  const del = useDelete();
  return (
    <>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="secondary" onClick={() => setPay(true)}><Plus /> Zahlung</Button>
        <RowMenu label={`Aktionen für ${d.creditor}`} items={[
          { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
          { icon: <Archive />, text: "Als getilgt markieren", onSelect: () => del("Schuld als vollständig getilgt markieren?", () => closeDebt(d.id)) },
        ]} />
      </div>
      {edit && <ControlledFormDialog title="Schuld bearbeiten" action={saveDebt} onClose={() => setEdit(false)}>{(s) => <DebtFields d={d} today={today} s={s} />}</ControlledFormDialog>}
      {pay && (
        <ControlledFormDialog title={`Zahlung an ${d.creditor}`} description="Tilgung und Zinsen getrennt erfassen" action={addDebtPayment} onClose={() => setPay(false)}>
          {(s) => (
            <>
              <input type="hidden" name="debt_id" value={d.id} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Tilgung" htmlFor="pp" error={fieldError(s, "principal")}><Input id="pp" name="principal" inputMode="decimal" className="num" defaultValue={centsToInput(d.monthly_rate_cents)} required /></Field>
                <Field label="Zinsen" htmlFor="pi"><Input id="pi" name="interest" inputMode="decimal" className="num" placeholder="0,00" /></Field>
              </div>
              <Field label="Bezahlt am" htmlFor="pd"><Input id="pd" type="date" name="paid_on" defaultValue={today} required /></Field>
              <Field label="Als Ausgabe buchen von" htmlFor="pacc" hint="Leer lassen, wenn die Zahlung schon als Buchung existiert.">
                <Select id="pacc" name="account_id" defaultValue=""><option value="">Nicht buchen</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
              </Field>
              <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" name="is_special" className="size-4 accent-[var(--primary)]" /> Sondertilgung</label>
              <SubmitButton className="w-full">Zahlung erfassen</SubmitButton>
            </>
          )}
        </ControlledFormDialog>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Sparziele
// ---------------------------------------------------------------------------
export type SavingsRow = { id: string; name: string; target_cents: number; saved_cents: number; reserved_cents: number; target_date: string | null };

function SavingsFields({ g, scope, s }: { g?: SavingsRow; scope: Scope; s: S }) {
  return (
    <>
      {g && <input type="hidden" name="id" value={g.id} />}
      <Field label="Name" htmlFor="sn" error={fieldError(s, "name")}><Input id="sn" name="name" defaultValue={g?.name} placeholder="z. B. Urlaub" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Ziel" htmlFor="st" error={fieldError(s, "target")}><Input id="st" name="target" inputMode="decimal" className="num" defaultValue={g ? centsToInput(g.target_cents) : ""} required /></Field>
        <Field label="Bereits gespart" htmlFor="ss"><Input id="ss" name="saved" inputMode="decimal" className="num" defaultValue={g ? centsToInput(g.saved_cents) : ""} placeholder="0,00" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Zurückgelegt" htmlFor="sr" hint="wird vom freien Geld abgezogen"><Input id="sr" name="reserved" inputMode="decimal" className="num" defaultValue={g ? centsToInput(g.reserved_cents) : ""} placeholder="0,00" /></Field>
        <Field label="Zieldatum" htmlFor="sd"><Input id="sd" type="date" name="target_date" defaultValue={g?.target_date ?? ""} /></Field>
      </div>
      {!g && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function SavingsDialog({ scope }: { scope: Scope }) {
  return (
    <FormDialog title="Neues Sparziel" action={saveSavingsGoal} openParam="sparziel" trigger={<Button size="sm"><Plus /> Sparziel</Button>}>
      {(s) => <SavingsFields scope={scope} s={s} />}
    </FormDialog>
  );
}

export function SavingsActions({ g, scope }: { g: SavingsRow; scope: Scope }) {
  const [edit, setEdit] = useState(false);
  const del = useDelete();
  return (
    <>
      <RowMenu label={`Aktionen für ${g.name}`} items={[
        { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(true) },
        { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Sparziel löschen?", () => deleteSavingsGoal(g.id)) },
      ]} />
      {edit && <ControlledFormDialog title="Sparziel bearbeiten" action={saveSavingsGoal} onClose={() => setEdit(false)}>{(s) => <SavingsFields g={g} scope={scope} s={s} />}</ControlledFormDialog>}
    </>
  );
}
