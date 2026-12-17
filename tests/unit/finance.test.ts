import { describe, expect, it } from "vitest";
import { allocate, formatCents, parseMoney } from "@/lib/money";
import { addMonthsClamped, financeMonth, periodRange } from "@/lib/dates";
import {
  budgetLevel, dailyBudget, forecast, freeMoney, incomeExpense, occurrences,
  openObligations, projectDebt, settlements, splitAmount, type Recurring, type TxLite,
} from "@/lib/finance/engine";

const rent: Recurring = {
  id: "rent", name: "Miete", amount_cents: -95000, frequency: "monthly",
  interval_count: 1, start_date: "2026-01-31", end_date: null, active: true,
};

describe("Geldbeträge", () => {
  it.each([
    ["87,43", 8743], ["87.43", 8743], ["1.234,56", 123456], ["1,234.56", 123456],
    ["12", 1200], ["12 €", 1200], ["-5,5", -550], ["1.234", 123400], ["0,07", 7],
    ["1.234.567,89", 123456789],
  ])("parst %s exakt", (input, cents) => {
    expect(parseMoney(input)).toBe(cents);
  });
  it.each(["", "abc", "12,3456", "1,2,3", "1.23.4"])("lehnt %s ab", (input) => {
    expect(parseMoney(input)).toBeNull();
  });
  it("formatiert deutsch", () => {
    expect(formatCents(123456).replace(/\u00a0/g, " ")).toBe("1.234,56 €");
  });
  it("verteilt ohne Rundungsverlust", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(1001, [70, 30]).reduce((a, b) => a + b)).toBe(1001);
  });
});

describe("Datumslogik", () => {
  it("klemmt Monatsende korrekt (Szenario 15: Monatswechsel)", () => {
    expect(addMonthsClamped("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsClamped("2026-12-15", 1)).toBe("2027-01-15");
  });
  it("berechnet individuellen Finanzmonat", () => {
    expect(financeMonth("2026-12-17", 25)).toEqual({ start: "2026-11-25", end: "2026-12-24" });
    expect(financeMonth("2026-12-25", 25)).toEqual({ start: "2026-12-25", end: "2027-01-24" });
    expect(financeMonth("2026-03-01", 1)).toEqual({ start: "2026-03-01", end: "2026-03-31" });
  });
  it("Woche beginnt montags", () => {
    expect(periodRange("weekly", "2026-12-17")).toEqual({ start: "2026-12-14", end: "2026-12-20" });
  });
});

describe("Wiederkehrende Buchungen", () => {
  it("behält den Ankertag nach kurzen Monaten bei", () => {
    expect(occurrences(rent, "2026-01-01", "2026-05-31")).toEqual([
      "2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30", "2026-05-31",
    ]);
  });
  it("berücksichtigt Teilzahlungen (Szenario 15)", () => {
    const txs: TxLite[] = [
      { amount_cents: -50000, kind: "expense", status: "posted", booked_on: "2026-12-01", recurring_id: "rent", recurring_due_date: "2026-12-31" },
    ];
    const open = openObligations([rent], txs, "2026-12-17", "2026-12-31");
    expect(open).toHaveLength(1);
    expect(open[0].amount_cents).toBe(-45000);
    expect(open[0].paid_cents).toBe(-50000);
    // vollständig bezahlt → nicht mehr offen
    txs.push({ amount_cents: -45000, kind: "expense", status: "posted", booked_on: "2026-12-10", recurring_id: "rent", recurring_due_date: "2026-12-31" });
    expect(openObligations([rent], txs, "2026-12-17", "2026-12-31")).toEqual([]);
  });
});

describe("Frei verfügbares Geld", () => {
  it("zieht gebuchte Ausgaben nicht doppelt ab und ignoriert erwartete Einnahmen", () => {
    // Saldo enthält bereits die gebuchte Teilzahlung → nur der offene Rest zählt
    const obligations = openObligations(
      [rent],
      [{ amount_cents: -50000, kind: "expense", status: "posted", booked_on: "2026-12-01", recurring_id: "rent", recurring_due_date: "2026-12-31" }],
      "2026-12-17", "2026-12-31",
    );
    const r = freeMoney({
      liquidBalanceCents: 200000,
      obligations,
      reservedCents: 30000,
      budgetReservations: [{ budget_cents: 40000, spent_cents: 25000 }],
    });
    expect(r.open_expenses_cents).toBe(45000);
    expect(r.budget_reserved_cents).toBe(15000);
    expect(r.free_cents).toBe(200000 - 45000 - 30000 - 15000);
  });
  it("Überzogenes Budget reserviert nichts Negatives", () => {
    const r = freeMoney({ liquidBalanceCents: 1000, obligations: [], reservedCents: 0, budgetReservations: [{ budget_cents: 100, spent_cents: 500 }] });
    expect(r.free_cents).toBe(1000);
  });
});

describe("Einnahmen/Ausgaben", () => {
  it("wertet Umbuchungen nicht als Einnahme oder Ausgabe", () => {
    const txs: TxLite[] = [
      { amount_cents: 300000, kind: "income", status: "posted", booked_on: "2026-12-01" },
      { amount_cents: -10000, kind: "expense", status: "posted", booked_on: "2026-12-02" },
      { amount_cents: -50000, kind: "transfer", status: "posted", booked_on: "2026-12-03" },
      { amount_cents: 50000, kind: "transfer", status: "posted", booked_on: "2026-12-03" },
      { amount_cents: 2000, kind: "refund", status: "posted", booked_on: "2026-12-04" },
      { amount_cents: -99999, kind: "expense", status: "pending", booked_on: "2026-12-05" },
      { amount_cents: -7000, kind: "expense", status: "posted", booked_on: "2026-11-30" },
    ];
    const r = incomeExpense(txs, "2026-12-01", "2026-12-31");
    expect(r.income_cents).toBe(300000);
    expect(r.expense_cents).toBe(8000);
    expect(r.savings_rate).toBeCloseTo(292000 / 300000);
  });
});

describe("Budgets", () => {
  it("warnt bei 75/90/100 %", () => {
    expect(budgetLevel(7400, 10000)).toBe("ok");
    expect(budgetLevel(7500, 10000)).toBe("warn75");
    expect(budgetLevel(9000, 10000)).toBe("warn90");
    expect(budgetLevel(10000, 10000)).toBe("over");
  });
  it("Tagesbudget", () => {
    expect(dailyBudget(14000, "2026-12-17", "2026-12-31")).toBe(933);
  });
});

describe("Prognose", () => {
  it("trennt sichere und unsichere Zahlungen", () => {
    const { points, events } = forecast({
      today: "2026-12-17",
      days: 30,
      startBalanceCents: 100000,
      recurrings: [{ ...rent, start_date: "2026-12-31" }, { ...rent, id: "salary", name: "Gehalt", amount_cents: 280000, start_date: "2026-12-28" }],
      txs: [],
      expected: [
        { id: "e1", title: "Steuer", amount_cents: 50000, received_cents: 0, expected_on: "2026-12-20", status: "confirmed" },
        { id: "e2", title: "Forderung", amount_cents: 10000, received_cents: 0, expected_on: "2026-12-22", status: "planned" },
        { id: "e3", title: "Abgelehnt", amount_cents: 99999, received_cents: 0, expected_on: "2026-12-22", status: "rejected" },
      ],
    });
    const last = points[points.length - 1];
    expect(events.map((e) => e.label)).not.toContain("Abgelehnt");
    expect(last.confirmed_cents).toBe(100000 + 280000 - 95000);
    expect(last.expected_cents).toBe(last.confirmed_cents + 50000);
    expect(last.optimistic_cents).toBe(last.expected_cents + 10000);
  });
  it("plant überfällige Ausgaben heute ein, überfällige Einnahmen nur optimistisch", () => {
    const { points, events } = forecast({
      today: "2026-12-17",
      days: 5,
      startBalanceCents: 100000,
      recurrings: [
        { ...rent, id: "phone", name: "Handy", amount_cents: -3000, start_date: "2026-12-10" },
        { ...rent, id: "salary", name: "Gehalt", amount_cents: 280000, start_date: "2026-12-15" },
      ],
      txs: [],
      expected: [],
    });
    expect(events.every((e) => e.date === "2026-12-17")).toBe(true);
    expect(points[0].confirmed_cents).toBe(97000);
    expect(points[0].optimistic_cents).toBe(377000);
  });
});

describe("Frei verfügbar mit Überfälligem", () => {
  it("zieht überfällige offene Ausgaben ab, Teilzahlungen mindern den Rest", () => {
    const phone: Recurring = { ...rent, id: "phone", name: "Handy", amount_cents: -3000, start_date: "2026-11-25" };
    const txs: TxLite[] = [{ amount_cents: -1000, kind: "expense", status: "posted", booked_on: "2026-12-01", recurring_id: "phone", recurring_due_date: "2026-11-25" }];
    const overdue = openObligations([phone], txs, "2026-10-18", "2026-12-16");
    const upcoming = openObligations([phone], txs, "2026-12-17", "2026-12-31");
    const r = freeMoney({ liquidBalanceCents: 50000, obligations: [...overdue, ...upcoming], reservedCents: 0, budgetReservations: [] });
    expect(overdue[0].amount_cents).toBe(-2000);
    expect(r.free_cents).toBe(50000 - 2000 - 3000);
  });
});

describe("Schulden", () => {
  it("berechnet Schuldenfreiheit inkl. Zinsen", () => {
    const p = projectDebt({ original_cents: 1200000, payments: [{ principal_cents: 200000 }], interest_rate: 6, monthly_rate_cents: 50000, from: "2026-12-01" });
    expect(p.remaining_cents).toBe(1000000);
    expect(p.months_to_payoff).toBe(22);
    expect(p.total_interest_cents).toBeGreaterThan(0);
  });
  it("erkennt Raten, die die Zinsen nicht decken", () => {
    const p = projectDebt({ original_cents: 1000000, payments: [], interest_rate: 12, monthly_rate_cents: 5000, from: "2026-12-01" });
    expect(p.months_to_payoff).toBeNull();
  });
});

describe("Gemeinsame Finanzen", () => {
  const members = [
    { user_id: "a", split_percent: 60, fixed_contribution_cents: null },
    { user_id: "b", split_percent: 40, fixed_contribution_cents: null },
  ];
  it("einkommensabhängig ohne Einkommensangabe", () => {
    const s = splitAmount("income_based", 10001, members);
    expect(s.get("a")! + s.get("b")!).toBe(10001);
    expect(s.get("a")).toBe(6001);
  });
  it("50/50", () => {
    const s = splitAmount("split_50_50", 999, members);
    expect([s.get("a"), s.get("b")]).toEqual([500, 499]);
  });
  it("Ausgleichszahlungen", () => {
    expect(settlements(new Map([["a", 3000], ["b", -1000], ["c", -2000]]))).toEqual([
      { from: "c", to: "a", amount_cents: 2000 },
      { from: "b", to: "a", amount_cents: 1000 },
    ]);
  });
});
