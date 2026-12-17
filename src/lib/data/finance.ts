import { addDays, financeMonth, periodRange, todayIn, type ISODate } from "@/lib/dates";
import {
  budgetLevel, dailyBudget, forecast, freeMoney, incomeExpense, openObligations, overdraft, projectDebt, spentInCategory,
  type ExpectedIncomeLite, type Recurring, type TxLite,
} from "@/lib/finance/engine";
import { familyOf, type DataParams, type DB } from "./params";

/**
 * Lädt alle Finanzdaten des aktuellen Bereichs (RLS-geschützt) und berechnet
 * Kennzahlen ausschließlich über die deterministische Finanz-Engine.
 * Läuft auf dem Server und im Browser (local-first).
 * Bereich "me": nur private Konten (household_id IS NULL) des Nutzers.
 * Bereich "family": nur Konten des aktiven Haushalts – keine privaten Daten.
 */
export async function fetchFinance(sb: DB, p: DataParams, opts: { horizonDays?: number } = {}) {
    const tz = p.timezone;
  const today = todayIn(tz);
  const month = financeMonth(today, p.monthStartDay);
  const lookback = addDays(month.start, -400);
  const family = familyOf(p);

  let accQ = sb.from("account_balances").select("*").eq("archived", false);
  accQ = family ? accQ.eq("household_id", family!) : accQ.is("household_id", null).eq("owner_id", p.userId);
  const { data: accounts = [] } = await accQ.order("name");
  const accountIds = (accounts ?? []).map((a) => a.account_id!).filter(Boolean);

  const empty = accountIds.length === 0;
  const [txRes, recRes, budRes, expRes, savRes, debtRes, catRes] = await Promise.all([
    empty ? { data: [] } : sb.from("transactions")
      .select("id,account_id,kind,status,amount_cents,booked_on,description,counterparty,category_id,recurring_id,recurring_due_date,transfer_group_id,note,source")
      .in("account_id", accountIds).gte("booked_on", lookback).order("booked_on", { ascending: false }).limit(5000),
    empty ? { data: [] } : sb.from("recurring_transactions").select("*").in("account_id", accountIds).eq("active", true),
    (family ? sb.from("budgets").select("*").eq("household_id", family!) : sb.from("budgets").select("*").is("household_id", null)),
    (family ? sb.from("expected_income").select("*").eq("household_id", family!) : sb.from("expected_income").select("*").is("household_id", null)).order("expected_on"),
    (family ? sb.from("savings_goals").select("*").eq("household_id", family!) : sb.from("savings_goals").select("*").is("household_id", null)),
    (family ? sb.from("debts").select("*, debt_payments(principal_cents, interest_cents, paid_on, is_special)").eq("household_id", family!)
      : sb.from("debts").select("*, debt_payments(principal_cents, interest_cents, paid_on, is_special)").is("household_id", null)).is("closed_at", null),
    sb.from("transaction_categories").select("id,name,kind,color,icon,parent_id,slug"),
  ]);

  const txs = (txRes.data ?? []) as (TxLite & { id: string; description: string; counterparty: string | null; transfer_group_id: string | null; note: string | null; source: string })[];
  const recurrings: Recurring[] = (recRes.data ?? []).map((r) => ({ ...r, is_certain: r.is_certain }));
  const expected = (expRes.data ?? []) as (ExpectedIncomeLite & { income_type: string; account_id: string | null; note: string | null })[];
  const categories = catRes.data ?? [];

  const liquid = (accounts ?? []).filter((a) => a.is_liquid).reduce((s, a) => s + (a.balance_cents ?? 0), 0);
  const total = (accounts ?? []).reduce((s, a) => s + (a.balance_cents ?? 0), 0);

  const obligations = openObligations(recurrings, txs, today, month.end);
  const overdue = openObligations(recurrings, txs, addDays(today, -60), addDays(today, -1));

  const budgets = (budRes.data ?? []).map((b) => {
    const range = periodRange(b.period, today, {
      weekStart: p.weekStart, monthStartDay: p.monthStartDay, start: b.start_date, end: b.end_date,
    });
    const catIds = b.category_id ? new Set([b.category_id, ...categories.filter((c) => c.parent_id === b.category_id).map((c) => c.id)]) : null;
    const spent = spentInCategory(txs, catIds, range.start, range.end);
    return { ...b, range, spent_cents: spent, level: budgetLevel(spent, b.amount_cents), daily_cents: dailyBudget(b.amount_cents - spent, today, range.end) };
  });

  const reserved = (savRes.data ?? []).reduce((s, g) => s + g.reserved_cents, 0);
  const free = freeMoney({
    liquidBalanceCents: liquid,
    // Überfällige, noch offene Ausgaben sind weiterhin geschuldet und werden mit abgezogen
    obligations: [...overdue, ...obligations],
    reservedCents: reserved,
    budgetReservations: budgets.filter((b) => b.reserve_in_free_money).map((b) => ({ budget_cents: b.amount_cents, spent_cents: b.spent_cents })),
  });
  const dispo = overdraft((accounts ?? []).map((a) => ({
    balance_cents: a.balance_cents ?? 0, credit_limit_cents: a.credit_limit_cents ?? 0, is_liquid: !!a.is_liquid,
  })), free.free_cents);
  const monthStats = incomeExpense(txs, month.start, month.end);
  const prevMonth = financeMonth(addDays(month.start, -1), p.monthStartDay);
  const prevStats = incomeExpense(txs, prevMonth.start, prevMonth.end);

  const horizon = opts.horizonDays ?? 90;
  const fc = forecast({ today, days: horizon, startBalanceCents: liquid, recurrings, txs, expected });

  const debts = (debtRes.data ?? []).map((d) => {
    const payments = (d.debt_payments ?? []) as { principal_cents: number; interest_cents: number; paid_on: string; is_special: boolean }[];
    return { ...d, payments, projection: projectDebt({ original_cents: d.original_cents, payments, interest_rate: Number(d.interest_rate), monthly_rate_cents: d.monthly_rate_cents, from: today }) };
  });

  const daysLeft = Math.max(1, Math.round((Date.parse(month.end) - Date.parse(today)) / 86400000) + 1);

  return {
    today,
    month,
    accounts: accounts ?? [],
    txs,
    recurrings: recRes.data ?? [],
    expected,
    savings: savRes.data ?? [],
    debts,
    budgets,
    categories,
    obligations,
    overdue,
    free,
    overdraft: dispo,
    liquid_cents: liquid,
    total_cents: total,
    month_stats: monthStats,
    prev_month_stats: prevStats,
    forecast: fc,
    daily_free_cents: Math.floor(Math.max(0, free.free_cents) / daysLeft),
    days_left: daysLeft,
  };
}

export type FinanceData = Awaited<ReturnType<typeof fetchFinance>>;

export function expectedTotals(expected: FinanceData["expected"], today: ISODate) {
  const open = expected.filter((e) => !["received", "rejected"].includes(e.status));
  return {
    open_cents: open.reduce((s, e) => s + (e.amount_cents - e.received_cents), 0),
    overdue: open.filter((e) => e.expected_on < today),
    next: open[0] ?? null,
  };
}

/**
 * Variante A „ein Bereich“: Gemeinsame Kennzahlen (frei verfügbar, Prognose …) bleiben
 * rein gemeinsam. Listen (Konten, Fixkosten, Budgets, Sparziele …) zeigen zusätzlich die
 * eigenen privaten Einträge. Jeder Eintrag ist in seinem eigenen Bereich berechnet,
 * deshalb ist das Zusammenlegen der Listen korrekt; Summen werden nie vermischt.
 */
export function mergeFinance(shared: FinanceData, priv: FinanceData | null) {
  if (!priv) return { ...shared, privateAccountIds: [] as string[], priv: null };
  return {
    ...shared,
    accounts: [...shared.accounts, ...priv.accounts],
    txs: [...shared.txs, ...priv.txs].sort((a, b) => (a.booked_on < b.booked_on ? 1 : a.booked_on > b.booked_on ? -1 : 0)),
    recurrings: [...shared.recurrings, ...priv.recurrings],
    expected: [...shared.expected, ...priv.expected],
    savings: [...shared.savings, ...priv.savings],
    debts: [...shared.debts, ...priv.debts],
    budgets: [...shared.budgets, ...priv.budgets],
    obligations: [...shared.obligations, ...priv.obligations],
    overdue: [...shared.overdue, ...priv.overdue],
    privateAccountIds: priv.accounts.map((a) => a.account_id!).filter(Boolean),
    priv,
  };
}
export type MergedFinance = ReturnType<typeof mergeFinance>;
