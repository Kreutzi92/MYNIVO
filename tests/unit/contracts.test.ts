import { describe, expect, it } from "vitest";
import { addMonthsIso, contractDates, noticeLabel, parseNoticeMonths } from "@/lib/finance/contracts";

describe("Verträge & Kündigungsfristen", () => {
  it("rechnet Monate wie Postgres (Monatsende wird abgeschnitten)", () => {
    expect(addMonthsIso("2026-12-31", -1)).toBe("2026-11-30");
    expect(addMonthsIso("2026-03-31", -1)).toBe("2026-02-28");
    expect(addMonthsIso("2026-01-15", 12)).toBe("2027-01-15");
    expect(addMonthsIso("2026-01-31", -13)).toBe("2024-12-31");
  });

  it("Kfz-Versicherung: Ende 31.12., 1 Monat Frist → Stichtag 30.11.", () => {
    expect(contractDates("2026-12-31", 1, "2026-11-15")).toEqual({ end: "2026-12-31", deadline: "2026-11-30", days_left: 15 });
  });

  it("Stichtag verpasst → Vertrag verlängert sich, nächster Stichtag im Folgejahr", () => {
    expect(contractDates("2026-12-31", 1, "2026-12-10")?.deadline).toBe("2027-11-30");
    expect(contractDates("2025-12-31", 3, "2026-12-17")).toMatchObject({ end: "2027-12-31", deadline: "2027-09-30" });
  });

  it("ohne Vertragsende oder Frist kein Stichtag", () => {
    expect(contractDates(null, 1, "2026-12-17")).toBeNull();
    expect(contractDates("2026-12-31", null, "2026-12-17")).toBeNull();
  });

  it("liest alte Freitext-Fristen", () => {
    expect(parseNoticeMonths("3 Monate")).toBe(3);
    expect(parseNoticeMonths("1 Jahr")).toBe(12);
    expect(parseNoticeMonths("6 Wochen zum Monatsende")).toBe(2);
    expect(parseNoticeMonths("sofort")).toBeNull();
    expect(noticeLabel(1)).toBe("1 Monat");
    expect(noticeLabel(24)).toBe("2 Jahre");
  });
});
