/**
 * MYNIVO Finanz-Engine – deterministisch, rein funktional, ohne I/O.
 * Wird von UI, Server und KI-Assistent gleichermaßen genutzt. Die KI
 * rechnet nie selbst, sondern ruft ausschließlich diese Funktionen auf.
 */
import { allocate, type Cents } from "../money";
import { addDays, addMonthsClamped, diffDays, fromISO, type ISODate } from "../dates";

export type Frequency = "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly";

export interface Recurring {
  id: string;
  name: string;
  amount_cents: Cents; // + Einnahme, − Ausgabe
  frequency: Frequency;
  interval_count: number;
  start_date: ISODate;
  end_date: ISODate | null;
  active: boolean;
  is_certain?: boolean;
  account_id?: string;
}

export interface TxLite {
  amount_cents: Cents;
  kind: "income" | "expense" | "transfer" | "refund";
  status: "pending" | "posted";
  booked_on: ISODate;
  category_id?: string | null;
  recurring_id?: string | null;
  recurring_due_date?: ISODate | null;
  account_id?: string;
}

export interface ExpectedIncomeLite {
  id: string;
  title: string;
  amount_cents: Cents;
  received_cents: Cents;
  expected_on: ISODate;
  status:
    | "planned" | "applied" | "processing" | "confirmed"
    | "partially_received" | "received" | "rejected" | "overdue";
}

const MONTHS: Record<Exclude<Frequency, "weekly">, number> = {
  monthly: 1,
  quarterly: 3,
  half_yearly: 6,
  yearly: 12,
};

/** Alle Fälligkeiten einer wiederkehrenden Buchung im Bereich [from, to]. */
export function occurrences(r: Recurring, from: ISODate, to: ISODate, limit = 1000): ISODate[] {
  if (!r.active) return [];
  const out: ISODate[] = [];
  const anchorDay = fromISO(r.start_date).getUTCDate();
  let i = 0;
  let current = r.start_date;
  while (current <= to && i < limit * 10) {
    if (r.end_date && current > r.end_date) break;
    if (current >= from) {
      out.push(current);
      if (out.length >= limit) break;
    }
    i += 1;
    current =
      r.frequency === "weekly"
        ? addDays(r.start_date, 7 * r.interval_count * i)
        : addMonthsClamped(r.start_date, MONTHS[r.frequency] * r.interval_count * i, anchorDay);
  }
  return out;
}

export interface OpenObligation {
  recurring_id: string;
  name: string;
  due_date: ISODate;
  amount_cents: Cents; // offener Rest (negativ bei Ausgaben)
  paid_cents: Cents;
  certain: boolean;
}

/**
 * Offene (noch nicht gebuchte) Fälligkeiten im Zeitraum. Teilzahlungen
 * (mehrere Buchungen mit gleicher recurring_id + recurring_due_date)
 * reduzieren den offenen Betrag. Bereits gebuchte Beträge stecken im
 * Kontostand und werden NICHT erneut abgezogen.
 */
export function openObligations(
  recurrings: Recurring[],
  txs: TxLite[],
  from: ISODate,
  to: ISODate,
  { includeOverdueSince }: { includeOverdueSince?: ISODate } = {},
): OpenObligation[] {
  const paid = new Map<string, Cents>();
  for (const t of txs) {
    if (!t.recurring_id || !t.recurring_due_date) continue;
    const k = `${t.recurring_id}|${t.recurring_due_date}`;
    paid.set(k, (paid.get(k) ?? 0) + t.amount_cents);
  }
  const out: OpenObligation[] = [];
  for (const r of recurrings) {
    for (const due of occurrences(r, includeOverdueSince ?? from, to)) {
      const p = paid.get(`${r.id}|${due}`) ?? 0;
      const remaining = r.amount_cents - p;
      // gleiche Richtung und Rest > 0 → offen
      if (Math.sign(remaining) === Math.sign(r.amount_cents) && remaining !== 0) {
        out.push({
          recurring_id: r.id,
          name: r.name,
          due_date: due,
          amount_cents: remaining,
          paid_cents: p,
          certain: r.is_certain ?? true,
        });
      }
    }
  }
  return out.sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export interface FreeMoneyInput {
  liquidBalanceCents: Cents; // Summe gebuchter Salden liquider Konten
  obligations: OpenObligation[]; // offene Fälligkeiten im Zeitraum
  reservedCents: Cents; // Rücklagen (Sparziele)
  budgetReservations: { budget_cents: Cents; spent_cents: Cents }[]; // nur Budgets mit Reservierung
  /** Ausgaben-Kategorien, die bereits über offene Fixkosten abgedeckt sind, zählen nicht doppelt. */
}

export interface FreeMoneyResult {
  available_cents: Cents;
  liquid_cents: Cents;
  open_expenses_cents: Cents;
  reserved_cents: Cents;
  budget_reserved_cents: Cents;
  free_cents: Cents;
}

/**
 * Frei verfügbar = liquider Saldo − offene Ausgaben-Verpflichtungen
 *                  − Rücklagen − noch nicht verbrauchte Budgetreservierungen.
 * Erwartete/offene Einnahmen werden bewusst NICHT addiert.
 */
export function freeMoney(input: FreeMoneyInput): FreeMoneyResult {
  const openExpenses = input.obligations
    .filter((o) => o.amount_cents < 0)
    .reduce((s, o) => s + -o.amount_cents, 0);
  const budgetReserved = input.budgetReservations.reduce(
    (s, b) => s + Math.max(0, b.budget_cents - Math.max(0, b.spent_cents)),
    0,
  );
  const free = input.liquidBalanceCents - openExpenses - input.reservedCents - budgetReserved;
  return {
    available_cents: input.liquidBalanceCents,
    liquid_cents: input.liquidBalanceCents,
    open_expenses_cents: openExpenses,
    reserved_cents: input.reservedCents,
    budget_reserved_cents: budgetReserved,
    free_cents: free,
  };
}

/** Einnahmen/Ausgaben im Zeitraum – Umbuchungen ausgeschlossen, Rückerstattungen mindern Ausgaben. */
export function incomeExpense(txs: TxLite[], from: ISODate, to: ISODate) {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (t.status !== "posted" || t.booked_on < from || t.booked_on > to) continue;
    if (t.kind === "income") income += t.amount_cents;
    else if (t.kind === "expense") expense += -t.amount_cents;
    else if (t.kind === "refund") expense -= t.amount_cents;
  }
  expense = Math.max(0, expense);
  const savingsRate = income > 0 ? (income - expense) / income : null;
  return { income_cents: income, expense_cents: expense, net_cents: income - expense, savings_rate: savingsRate };
}

/** Ausgaben einer Kategorie im Zeitraum (inkl. Rückerstattungen). */
export function spentInCategory(txs: TxLite[], categoryIds: Set<string> | null, from: ISODate, to: ISODate): Cents {
  let s = 0;
  for (const t of txs) {
    if (t.status !== "posted" || t.booked_on < from || t.booked_on > to) continue;
    if (categoryIds && (!t.category_id || !categoryIds.has(t.category_id))) continue;
    if (t.kind === "expense") s += -t.amount_cents;
    if (t.kind === "refund") s -= t.amount_cents;
  }
  return Math.max(0, s);
}

export type BudgetLevel = "ok" | "warn75" | "warn90" | "over";
export function budgetLevel(spent: Cents, budget: Cents): BudgetLevel {
  if (budget <= 0) return "ok";
  const ratio = spent / budget;
  if (ratio >= 1) return "over";
  if (ratio >= 0.9) return "warn90";
  if (ratio >= 0.75) return "warn75";
  return "ok";
}

/** Tagesbudget: verbleibendes Budget gleichmäßig auf verbleibende Tage inkl. heute. */
export function dailyBudget(remaining: Cents, today: ISODate, periodEnd: ISODate): Cents {
  const days = diffDays(today, periodEnd) + 1;
  if (days <= 0) return 0;
  return Math.floor(Math.max(0, remaining) / days);
}

// ---------------------------------------------------------------------------
// Prognose
// ---------------------------------------------------------------------------
export interface ForecastPoint {
  date: ISODate;
  confirmed_cents: Cents; // nur sichere Zahlungen
  expected_cents: Cents; // + bestätigte erwartete Einnahmen
  optimistic_cents: Cents; // + alle nicht abgelehnten erwarteten Einnahmen
}
export interface ForecastEvent {
  date: ISODate;
  label: string;
  amount_cents: Cents;
  certainty: "certain" | "likely" | "uncertain";
}

const LIKELY: ExpectedIncomeLite["status"][] = ["confirmed", "partially_received"];
const UNCERTAIN: ExpectedIncomeLite["status"][] = ["planned", "applied", "processing", "overdue"];

export function forecast(params: {
  today: ISODate;
  days: number;
  startBalanceCents: Cents;
  recurrings: Recurring[];
  txs: TxLite[];
  expected: ExpectedIncomeLite[];
}): { points: ForecastPoint[]; events: ForecastEvent[] } {
  const { today, days, startBalanceCents } = params;
  const end = addDays(today, days);
  const events: ForecastEvent[] = [];
  // Überfällige Fälligkeiten (bis 60 Tage) werden vorsichtig als "heute fällig" eingeplant
  for (const o of openObligations(params.recurrings, params.txs, addDays(today, -60), end)) {
    events.push({
      date: o.due_date < today ? today : o.due_date,
      label: o.name,
      amount_cents: o.amount_cents,
      // Überfällige Einnahmen sind ausgeblieben → nie "sicher"
      certainty: o.certain && !(o.amount_cents > 0 && o.due_date < today) ? "certain" : "uncertain",
    });
  }
  for (const e of params.expected) {
    const rest = e.amount_cents - e.received_cents;
    if (rest <= 0 || e.status === "received" || e.status === "rejected") continue;
    const date = e.expected_on < today ? today : e.expected_on;
    if (date > end) continue;
    events.push({
      date,
      label: e.title,
      amount_cents: rest,
      certainty: LIKELY.includes(e.status) ? "likely" : UNCERTAIN.includes(e.status) ? "uncertain" : "uncertain",
    });
  }
  events.sort((a, b) => a.date.localeCompare(b.date));

  const points: ForecastPoint[] = [];
  let confirmed = startBalanceCents;
  let expected = startBalanceCents;
  let optimistic = startBalanceCents;
  let idx = 0;
  for (let d = 0; d <= days; d++) {
    const date = addDays(today, d);
    while (idx < events.length && events[idx].date === date) {
      const ev = events[idx];
      const isIncome = ev.amount_cents > 0;
      // Ausgaben zählen immer in allen Szenarien (vorsichtige Planung)
      if (!isIncome || ev.certainty === "certain") {
        confirmed += ev.amount_cents;
        expected += ev.amount_cents;
        optimistic += ev.amount_cents;
      } else if (ev.certainty === "likely") {
        expected += ev.amount_cents;
        optimistic += ev.amount_cents;
      } else {
        optimistic += ev.amount_cents;
      }
      idx++;
    }
    points.push({ date, confirmed_cents: confirmed, expected_cents: expected, optimistic_cents: optimistic });
  }
  return { points, events };
}

// ---------------------------------------------------------------------------
// Schulden
// ---------------------------------------------------------------------------
export interface DebtProjection {
  remaining_cents: Cents;
  paid_principal_cents: Cents;
  months_to_payoff: number | null; // null = Rate deckt Zinsen nicht
  payoff_date: ISODate | null;
  total_interest_cents: Cents;
  schedule: { date: ISODate; balance_cents: Cents }[];
}

export function projectDebt(params: {
  original_cents: Cents;
  payments: { principal_cents: Cents }[];
  interest_rate: number; // % p. a.
  monthly_rate_cents: Cents;
  from: ISODate;
  maxMonths?: number;
}): DebtProjection {
  const paid = params.payments.reduce((s, p) => s + p.principal_cents, 0);
  let balance = Math.max(0, params.original_cents - paid);
  const remaining = balance;
  const monthlyRate = params.interest_rate / 100 / 12;
  const schedule = [{ date: params.from, balance_cents: balance }];
  let totalInterest = 0;
  let months = 0;
  const max = params.maxMonths ?? 600;
  if (balance === 0) {
    return { remaining_cents: 0, paid_principal_cents: paid, months_to_payoff: 0, payoff_date: params.from, total_interest_cents: 0, schedule };
  }
  while (balance > 0 && months < max) {
    const interest = Math.round(balance * monthlyRate);
    const principal = params.monthly_rate_cents - interest;
    if (principal <= 0) {
      return { remaining_cents: remaining, paid_principal_cents: paid, months_to_payoff: null, payoff_date: null, total_interest_cents: 0, schedule };
    }
    totalInterest += interest;
    balance = Math.max(0, balance - principal);
    months++;
    schedule.push({ date: addMonthsClamped(params.from, months), balance_cents: balance });
  }
  return {
    remaining_cents: remaining,
    paid_principal_cents: paid,
    months_to_payoff: balance === 0 ? months : null,
    payoff_date: balance === 0 ? addMonthsClamped(params.from, months) : null,
    total_interest_cents: totalInterest,
    schedule,
  };
}

// ---------------------------------------------------------------------------
// Gemeinsame Finanzen – Aufteilung ohne Offenlegung von Einkommen
// ---------------------------------------------------------------------------
export type SplitModel =
  | "shared_pool" | "separate" | "split_50_50" | "income_based"
  | "custom_percent" | "fixed_contribution" | "per_bill";

export interface SplitMember {
  user_id: string;
  split_percent: number | null; // vom Mitglied selbst gepflegt (auch für einkommensabhängig)
  fixed_contribution_cents: Cents | null;
}

/**
 * Anteile je Mitglied für einen gemeinsamen Betrag. Beim einkommensabhängigen
 * Modell pflegt jedes Mitglied nur seinen Prozentanteil – das Einkommen selbst
 * wird nie gespeichert oder geteilt.
 */
export function splitAmount(model: SplitModel, total: Cents, members: SplitMember[]): Map<string, Cents> {
  const res = new Map<string, Cents>();
  if (members.length === 0) return res;
  let weights: number[];
  switch (model) {
    case "income_based":
    case "custom_percent":
      weights = members.map((m) => Math.max(0, m.split_percent ?? 0));
      if (weights.every((w) => w === 0)) weights = members.map(() => 1);
      break;
    case "fixed_contribution":
      weights = members.map((m) => Math.max(0, m.fixed_contribution_cents ?? 0));
      if (weights.every((w) => w === 0)) weights = members.map(() => 1);
      break;
    default:
      weights = members.map(() => 1);
  }
  allocate(total, weights).forEach((v, i) => res.set(members[i].user_id, v));
  return res;
}

/** Ausgleichszahlungen: wer hat mehr gezahlt als sein Anteil? */
export function settlements(balances: Map<string, Cents>): { from: string; to: string; amount_cents: Cents }[] {
  const debtors = [...balances].filter(([, v]) => v < 0).map(([k, v]) => ({ k, v: -v })).sort((a, b) => b.v - a.v);
  const creditors = [...balances].filter(([, v]) => v > 0).map(([k, v]) => ({ k, v })).sort((a, b) => b.v - a.v);
  const out: { from: string; to: string; amount_cents: Cents }[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amt = Math.min(debtors[i].v, creditors[j].v);
    if (amt > 0) out.push({ from: debtors[i].k, to: creditors[j].k, amount_cents: amt });
    debtors[i].v -= amt;
    creditors[j].v -= amt;
    if (debtors[i].v === 0) i++;
    if (creditors[j].v === 0) j++;
  }
  return out;
}

export interface OverdraftAccount { balance_cents: number; credit_limit_cents: number; is_liquid: boolean }
export type OverdraftLevel = "none" | "ok" | "used" | "high" | "over";

/**
 * Dispo-Rahmen: wird NICHT als frei verfügbares Geld gezählt (es ist ein teurer Kredit),
 * sondern als zusätzlicher Spielraum ausgewiesen.
 * - limit: Summe der Kreditrahmen liquider Konten
 * - used: wie viel davon aktuell genutzt ist (Minus-Salden, höchstens bis zur Grenze gezählt)
 * - withOverdraft: frei verfügbar + Rahmen = was bis zur Grenze noch ausgegeben werden kann
 * - coveredByOverdraft: frei verfügbar ist negativ, wird aber vom Dispo noch gedeckt
 */
export function overdraft(accounts: OverdraftAccount[], freeCents: number) {
  const liquid = accounts.filter((a) => a.is_liquid);
  const limit = liquid.reduce((s, a) => s + Math.max(0, a.credit_limit_cents), 0);
  const used = liquid.reduce((s, a) => s + Math.max(0, -a.balance_cents), 0);
  return {
    limit_cents: limit,
    used_cents: used,
    with_overdraft_cents: freeCents + limit,
    covered_by_overdraft: limit > 0 && freeCents < 0 && freeCents + limit >= 0,
    exceeded: freeCents + limit < 0 && limit > 0,
  };
}

/** Ampel für ein einzelnes Konto: grün ohne Minus, gelb ab Nutzung, orange ab 75 %, rot über der Grenze. */
export function overdraftLevel(balanceCents: number, limitCents: number): OverdraftLevel {
  if (limitCents <= 0) return balanceCents < 0 ? "over" : "none";
  if (balanceCents >= 0) return "ok";
  const used = -balanceCents;
  if (used > limitCents) return "over";
  return used / limitCents >= 0.75 ? "high" : "used";
}
