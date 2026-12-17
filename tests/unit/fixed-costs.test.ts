import { describe, expect, it } from "vitest";
import { monthlyCents, summarizeFixedCosts, yearlyCents, type FixedCostInput } from "@/lib/finance/fixed-costs";

const base = { start_date: "2026-01-01", end_date: null, contract_end: null, interval_count: 1, frequency: "monthly" };
const r = (o: Partial<FixedCostInput> & { id: string; amount_cents: number; obligation_type: string }): FixedCostInput => ({ name: o.id, ...base, ...o });

describe("Fixkosten & Abos", () => {
  it("rechnet Intervalle korrekt auf Monat und Jahr um", () => {
    expect(yearlyCents({ amount_cents: -1299, frequency: "monthly", interval_count: 1 })).toBe(-15588);
    expect(monthlyCents({ amount_cents: -12000, frequency: "yearly", interval_count: 1 })).toBe(-1000);
    expect(monthlyCents({ amount_cents: -30000, frequency: "quarterly", interval_count: 1 })).toBe(-10000);
    expect(monthlyCents({ amount_cents: -1000, frequency: "monthly", interval_count: 2 })).toBe(-500);
    expect(yearlyCents({ amount_cents: -1000, frequency: "weekly", interval_count: 1 })).toBe(-52000);
  });

  it("summiert Fixkosten, Abos und Gruppen – Einnahmen getrennt", () => {
    const s = summarizeFixedCosts([
      r({ id: "miete", amount_cents: -95000, obligation_type: "rent" }),
      r({ id: "strom", amount_cents: -8500, obligation_type: "electricity" }),
      r({ id: "stream", amount_cents: -1299, obligation_type: "streaming" }),
      r({ id: "musik", amount_cents: -1099, obligation_type: "subscription" }),
      r({ id: "gym-jahr", amount_cents: -36000, obligation_type: "membership", frequency: "yearly" }),
      r({ id: "haftpflicht", amount_cents: -6000, obligation_type: "insurance", frequency: "yearly" }),
      r({ id: "gehalt", amount_cents: 320000, obligation_type: "salary" }),
    ], "2026-12-17");

    expect(s.count).toBe(6);
    expect(s.abos).toEqual({ count: 3, monthly_cents: 1299 + 1099 + 3000, yearly_cents: 15588 + 13188 + 36000 });
    expect(s.monthly_cents).toBe(95000 + 8500 + 1299 + 1099 + 3000 + 500);
    expect(s.income_monthly_cents).toBe(320000);
    expect(s.left_after_fixed_cents).toBe(320000 - s.monthly_cents);
    expect(s.share_of_income).toBeCloseTo(s.monthly_cents / 320000);
    expect(s.groups[0].key).toBe("wohnen");
    expect(s.groups.find((g) => g.key === "abos")?.count).toBe(3);
  });

  it("lässt beendete Verträge weg und meldet bald endende", () => {
    const s = summarizeFixedCosts([
      r({ id: "alt", amount_cents: -999, obligation_type: "streaming", end_date: "2026-11-30" }),
      r({ id: "handy", amount_cents: -2999, obligation_type: "mobile", contract_end: "2027-02-01" }),
      r({ id: "kredit", amount_cents: -25000, obligation_type: "loan", contract_end: "2029-01-01" }),
      r({ id: "pausiert", amount_cents: -500, obligation_type: "subscription", active: false }),
    ], "2026-12-17");
    expect(s.count).toBe(2);
    expect(s.abos.count).toBe(0);
    expect(s.ending_soon.map((x) => x.id)).toEqual(["handy"]);
    expect(s.share_of_income).toBeNull();
  });
});

describe("Fixkosten: Kündigungsstichtag", () => {
  it("meldet Verträge nach Stichtag statt nach Vertragsende", () => {
    const s = summarizeFixedCosts([
      r({ id: "kfz", amount_cents: -48000, obligation_type: "insurance", frequency: "yearly", contract_end: "2026-12-31", notice_months: 1 }),
      r({ id: "strom", amount_cents: -8500, obligation_type: "electricity", contract_end: "2027-06-30", notice_months: 6 }),
      r({ id: "handy", amount_cents: -2999, obligation_type: "mobile", contract_end: "2027-09-30", notice_months: 3 }),
    ], "2026-11-15");
    expect(s.ending_soon.map((x) => [x.id, x.act_by])).toEqual([["kfz", "2026-11-30"], ["strom", "2026-12-30"]]);
  });
});
