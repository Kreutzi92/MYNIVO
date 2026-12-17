import { contractDates } from "./contracts";

/**
 * Fixkosten & Abos: rechnet alle wiederkehrenden Zahlungen auf Monat und Jahr um,
 * gruppiert sie (Wohnen, Abos, Versicherungen …) und findet bald endende Verträge.
 * Rein und deterministisch – Beträge in Cent, Ausgaben negativ.
 */

export type FixedCostInput = {
  id: string;
  name: string;
  amount_cents: number;
  frequency: "weekly" | "monthly" | "quarterly" | "half_yearly" | "yearly" | string;
  interval_count: number;
  obligation_type: string;
  start_date: string;
  end_date: string | null;
  contract_end: string | null;
  notice_months?: number | null;
  vehicle_id?: string | null;
  active?: boolean;
};

const PER_YEAR: Record<string, number> = { weekly: 52, monthly: 12, quarterly: 4, half_yearly: 2, yearly: 1 };

export type FixedGroupKey = "wohnen" | "kommunikation" | "abos" | "versicherung" | "mobilitaet" | "kredite" | "sonstiges";

export const FIXED_GROUPS: Record<FixedGroupKey, { label: string; types: string[] }> = {
  wohnen: { label: "Wohnen & Energie", types: ["rent", "electricity", "gas"] },
  kommunikation: { label: "Internet & Handy", types: ["internet", "mobile"] },
  abos: { label: "Abos & Mitgliedschaften", types: ["streaming", "subscription", "membership"] },
  versicherung: { label: "Versicherungen", types: ["insurance"] },
  mobilitaet: { label: "Mobilität", types: ["vehicle"] },
  kredite: { label: "Kredite", types: ["loan"] },
  sonstiges: { label: "Sonstiges", types: ["custom", "salary", "child_benefit"] },
};

export const ABO_TYPES = FIXED_GROUPS.abos.types;

export function groupOf(type: string): FixedGroupKey {
  for (const [k, g] of Object.entries(FIXED_GROUPS)) if (g.types.includes(type)) return k as FixedGroupKey;
  return "sonstiges";
}

/** Betrag pro Jahr (vorzeichenbehaftet). „alle 2 Monate“ = monthly mit interval_count 2. */
export function yearlyCents(r: Pick<FixedCostInput, "amount_cents" | "frequency" | "interval_count">): number {
  return Math.round((r.amount_cents * (PER_YEAR[r.frequency] ?? 12)) / Math.max(1, r.interval_count));
}

/** Betrag pro Monat (vorzeichenbehaftet), aus dem Jahresbetrag – so bleiben Jahres-Abos korrekt verteilt. */
export function monthlyCents(r: Pick<FixedCostInput, "amount_cents" | "frequency" | "interval_count">): number {
  return Math.round(yearlyCents(r) / 12);
}

/** Läuft der Vertrag am Stichtag noch? (Start erreicht, Ende nicht überschritten, aktiv) */
export function isRunning(r: FixedCostInput, today: string): boolean {
  return r.active !== false && r.start_date <= today && (!r.end_date || r.end_date >= today);
}

const addDaysIso = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export function summarizeFixedCosts(list: FixedCostInput[], today: string, opts: { soonDays?: number } = {}) {
  // Noch nicht begonnene Verträge zählen trotzdem mit (z. B. neue Miete ab nächstem Monat) – nur beendete nicht
  const running = list.filter((r) => r.active !== false && (!r.end_date || r.end_date >= today));
  const expenses = running.filter((r) => r.amount_cents < 0);
  const incomes = running.filter((r) => r.amount_cents > 0);

  const sumMonthly = (xs: FixedCostInput[]) => xs.reduce((s, r) => s + monthlyCents(r), 0);
  const sumYearly = (xs: FixedCostInput[]) => xs.reduce((s, r) => s + yearlyCents(r), 0);

  const expenseMonthly = -sumMonthly(expenses); // positiv
  const incomeMonthly = sumMonthly(incomes);

  const groups = (Object.keys(FIXED_GROUPS) as FixedGroupKey[])
    .map((key) => {
      const items = expenses.filter((r) => groupOf(r.obligation_type) === key)
        .sort((a, b) => monthlyCents(a) - monthlyCents(b)); // teuerste zuerst (negativ)
      return { key, label: FIXED_GROUPS[key].label, count: items.length, monthly_cents: -sumMonthly(items), yearly_cents: -sumYearly(items), items };
    })
    .filter((g) => g.count > 0)
    .sort((a, b) => b.monthly_cents - a.monthly_cents);

  const abos = expenses.filter((r) => ABO_TYPES.includes(r.obligation_type));

  const soonLimit = addDaysIso(today, opts.soonDays ?? 90);
  // Mit Kündigungsfrist zählt der Stichtag (bis wann kündigen), sonst das Vertragsende
  const endingSoon = running
    .map((r) => {
      const d = contractDates(r.contract_end, r.notice_months ?? null, today);
      const act = d ? d.deadline : r.contract_end;
      return { ...r, act_by: act, contract_next_end: d?.end ?? r.contract_end };
    })
    .filter((r) => r.act_by && r.act_by >= today && r.act_by <= soonLimit)
    .sort((a, b) => (a.act_by! < b.act_by! ? -1 : 1));

  return {
    count: expenses.length,
    monthly_cents: expenseMonthly,
    yearly_cents: -sumYearly(expenses),
    income_monthly_cents: incomeMonthly,
    /** Anteil der festen Einnahmen, der für Fixkosten draufgeht (null ohne feste Einnahmen) */
    share_of_income: incomeMonthly > 0 ? expenseMonthly / incomeMonthly : null,
    /** Was nach Fixkosten von den festen Einnahmen übrig bleibt */
    left_after_fixed_cents: incomeMonthly - expenseMonthly,
    groups,
    abos: { count: abos.length, monthly_cents: -sumMonthly(abos), yearly_cents: -sumYearly(abos) },
    ending_soon: endingSoon,
  };
}

export type FixedCostSummary = ReturnType<typeof summarizeFixedCosts>;
