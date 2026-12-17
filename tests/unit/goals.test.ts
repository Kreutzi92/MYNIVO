import { describe, expect, it } from "vitest";
import { bestStreak, completionRate, currentStreak, goalPace, goalProgress, periodKey, previousPeriod } from "@/lib/goals";

const e = (...dates: string[]) => dates.map((d) => ({ entry_date: d, count: 1 }));

describe("Perioden", () => {
  it("Woche beginnt am Montag", () => {
    expect(periodKey("2026-12-17", "weekly")).toBe("2026-12-14"); // Donnerstag → Montag
    expect(periodKey("2026-12-14", "weekly")).toBe("2026-12-14");
    expect(periodKey("2026-12-20", "weekly")).toBe("2026-12-14"); // Sonntag
    expect(periodKey("2026-12-20", "weekly", 0)).toBe("2026-12-20"); // Woche ab Sonntag
  });
  it("Monatswechsel über den Jahreswechsel", () => {
    expect(previousPeriod("2026-01", "monthly")).toBe("2025-12");
    expect(previousPeriod("2026-03-01", "daily")).toBe("2026-02-28");
  });
});

describe("Serien", () => {
  it("heute noch offen bricht die Serie nicht", () => {
    expect(currentStreak(e("2026-12-14", "2026-12-15", "2026-12-16"), "daily", 1, "2026-12-17")).toBe(3);
  });
  it("heute erledigt zählt mit", () => {
    expect(currentStreak(e("2026-12-15", "2026-12-16", "2026-12-17"), "daily", 1, "2026-12-17")).toBe(3);
  });
  it("Lücke beendet die Serie", () => {
    expect(currentStreak(e("2026-12-13", "2026-12-15", "2026-12-16"), "daily", 1, "2026-12-17")).toBe(2);
    expect(currentStreak(e("2026-12-10"), "daily", 1, "2026-12-17")).toBe(0);
  });
  it("Wochenziel 3× pro Woche", () => {
    const entries = e("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-08", "2026-12-09", "2026-12-11", "2026-12-15");
    expect(currentStreak(entries, "weekly", 3, "2026-12-17")).toBe(2); // KW 49 + 50 erfüllt, KW 51 läuft
  });
  it("Zählungen werden summiert (z. B. 8 Gläser Wasser)", () => {
    expect(currentStreak([{ entry_date: "2026-12-16", count: 5 }, { entry_date: "2026-12-16", count: 3 }], "daily", 8, "2026-12-17")).toBe(1);
  });
  it("beste Serie", () => {
    expect(bestStreak(e("2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"), "daily", 1)).toBe(3);
    expect(bestStreak(e("2026-11-03", "2026-12-01"), "monthly", 1)).toBe(2);
  });
  it("Erfüllungsquote berücksichtigt das Startdatum", () => {
    expect(completionRate(e("2026-12-16", "2026-12-17"), 1, "2026-12-17", 30, "2026-12-16")).toBe(1);
    expect(completionRate(e("2026-12-17"), 1, "2026-12-17", 10)).toBeCloseTo(0.1);
  });
});

describe("Ziele", () => {
  it("steigende und fallende Ziele", () => {
    expect(goalProgress(0, 25, 100)).toBe(25);
    expect(goalProgress(90, 85, 80)).toBe(50);
    expect(goalProgress(90, 95, 80)).toBe(0);
    expect(goalProgress(0, 150, 100)).toBe(100);
  });
  it("Plan-Abgleich", () => {
    expect(goalPace("2026-01-01", "2026-12-31", 50, "2026-07-01")?.onTrack).toBe(true);
    expect(goalPace("2026-01-01", "2026-12-31", 10, "2026-07-01")?.onTrack).toBe(false);
    expect(goalPace("2026-01-01", null, 10, "2026-07-01")).toBeNull();
  });
});

import { ageOn, daysUntilBirthday } from "@/lib/dates";
describe("Geburtstage", () => {
  it("Alter", () => {
    expect(ageOn("2018-12-18", "2026-12-17")).toBe(7);
    expect(ageOn("2018-12-17", "2026-12-17")).toBe(8);
  });
  it("Tage bis zum Geburtstag inkl. 29. Februar", () => {
    expect(daysUntilBirthday("2018-12-17", "2026-12-17")).toBe(0);
    expect(daysUntilBirthday("2018-12-16", "2026-12-17")).toBe(364);
    expect(daysUntilBirthday("2020-02-29", "2027-02-27")).toBe(1); // 2027 kein Schaltjahr → 28.02.
  });
});
