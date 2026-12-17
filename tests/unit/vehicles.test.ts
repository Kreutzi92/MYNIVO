import { describe, expect, it } from "vitest";
import { averageConsumption, consumptionIntervals, costPerKm, currentOdometer, dueStatus, type FuelEntry } from "@/lib/vehicles";

const f = (filled_on: string, odometer_km: number, liters: number, full_tank = true): FuelEntry => ({ filled_on, odometer_km, liters, kwh: null, total_cents: Math.round(liters * 180), full_tank });

describe("Verbrauch (Volltank-Methode)", () => {
  it("erste Tankung ist nur Anker", () => {
    expect(consumptionIntervals([f("2026-11-01", 10000, 40)], "l")).toEqual([]);
  });
  it("einfaches Intervall", () => {
    const iv = consumptionIntervals([f("2026-11-01", 10000, 40), f("2026-11-15", 10600, 36)], "l");
    expect(iv).toHaveLength(1);
    expect(iv[0].per100).toBeCloseTo(6);
  });
  it("Teilbetankungen werden bis zur nächsten Volltankung aufsummiert", () => {
    const iv = consumptionIntervals([f("2026-11-01", 10000, 40), f("2026-11-08", 10300, 10, false), f("2026-11-15", 10800, 38)], "l");
    expect(iv).toHaveLength(1);
    expect(iv[0].km).toBe(800);
    expect(iv[0].per100).toBeCloseTo(6);
  });
  it("Teilbetankung vor der ersten Volltankung wird ignoriert", () => {
    expect(averageConsumption([f("2026-10-25", 9800, 20, false), f("2026-11-01", 10000, 40), f("2026-11-15", 10500, 35)], "l")).toBeCloseTo(7);
  });
  it("Durchschnitt nach Strecke gewichtet", () => {
    // 500 km × 6 l + 1000 km × 7,5 l = 30 + 75 = 105 l / 1500 km = 7 l
    expect(averageConsumption([f("a", 0, 1), f("b", 500, 30), f("c", 1500, 75)], "l")).toBeCloseTo(7);
  });
  it("Elektro in kWh", () => {
    const e = [{ filled_on: "2026-11-01", odometer_km: 0, liters: null, kwh: 50, total_cents: 2000, full_tank: true }, { filled_on: "2026-11-05", odometer_km: 300, liters: null, kwh: 54, total_cents: 2100, full_tank: true }];
    expect(averageConsumption(e, "kwh")).toBeCloseTo(18);
  });
});

describe("Kosten und Fälligkeiten", () => {
  it("Kilometerstand", () => {
    expect(currentOdometer(50000, [50100, null, 50050])).toBe(50100);
    expect(currentOdometer(50000, [])).toBe(50000);
  });
  it("Kosten pro km inkl. anteiliger Fixkosten", () => {
    const r = costPerKm({ from: "2026-01-01", to: "2026-12-31", fuel: [{ filled_on: "2026-05-01", total_cents: 100000, odometer_km: 0 }], maintenance: [{ done_on: "2026-06-01", cost_cents: 50000 }], yearlyFixedCents: 50000, kmDriven: 10000 });
    expect(r?.total).toBe(200000);
    expect(r?.perKmCents).toBe(20);
    expect(costPerKm({ from: "2026-01-01", to: "2026-01-31", fuel: [], maintenance: [], yearlyFixedCents: 0, kmDriven: 0 })).toBeNull();
  });
  it("Fälligkeit", () => {
    expect(dueStatus("2026-12-01", "2026-12-17")).toBe("overdue");
    expect(dueStatus("2027-01-31", "2026-12-17")).toBe("soon");
    expect(dueStatus("2027-06-01", "2026-12-17")).toBe("ok");
    expect(dueStatus(null, "2026-12-17")).toBeNull();
  });
});
