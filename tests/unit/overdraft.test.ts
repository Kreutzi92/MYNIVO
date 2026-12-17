import { describe, expect, it } from "vitest";
import { overdraft, overdraftLevel } from "@/lib/finance/engine";

describe("Dispo / Kreditrahmen", () => {
  it("zählt den Dispo nicht als frei verfügbar, weist ihn aber als Spielraum aus", () => {
    // Girokonto −850 € bei 2.000 € Dispo, frei verfügbar −1.200 € (nach Fixkosten)
    const o = overdraft([{ balance_cents: -85000, credit_limit_cents: 200000, is_liquid: true }], -120000);
    expect(o.limit_cents).toBe(200000);
    expect(o.used_cents).toBe(85000);
    expect(o.with_overdraft_cents).toBe(80000);
    expect(o.covered_by_overdraft).toBe(true);
    expect(o.exceeded).toBe(false);
  });

  it("erkennt, wenn selbst der Dispo nicht mehr reicht", () => {
    const o = overdraft([{ balance_cents: -150000, credit_limit_cents: 100000, is_liquid: true }], -180000);
    expect(o.with_overdraft_cents).toBe(-80000);
    expect(o.exceeded).toBe(true);
  });

  it("ignoriert Rahmen nicht-liquider Konten und Konten ohne Dispo", () => {
    const o = overdraft([
      { balance_cents: 50000, credit_limit_cents: 0, is_liquid: true },
      { balance_cents: 900000, credit_limit_cents: 500000, is_liquid: false },
    ], 30000);
    expect(o.limit_cents).toBe(0);
    expect(o.with_overdraft_cents).toBe(30000);
    expect(o.covered_by_overdraft).toBe(false);
  });

  it("stuft die Nutzung je Konto ein", () => {
    expect(overdraftLevel(1000, 200000)).toBe("ok");
    expect(overdraftLevel(-50000, 200000)).toBe("used");
    expect(overdraftLevel(-160000, 200000)).toBe("high");
    expect(overdraftLevel(-210000, 200000)).toBe("over");
    expect(overdraftLevel(-100, 0)).toBe("over");
    expect(overdraftLevel(100, 0)).toBe("none");
  });
});
