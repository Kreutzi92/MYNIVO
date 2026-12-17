import { describe, expect, it } from "vitest";
import { zonedParts, zonedToUtc } from "@/lib/tz";

const TZ = "Europe/Berlin";
describe("Zeitzonen", () => {
  it("Winterzeit (UTC+1)", () => {
    expect(zonedToUtc("2026-12-17", "09:30", TZ).toISOString()).toBe("2026-12-17T08:30:00.000Z");
  });
  it("Sommerzeit (UTC+2)", () => {
    expect(zonedToUtc("2026-07-01", "09:30", TZ).toISOString()).toBe("2026-07-01T07:30:00.000Z");
  });
  it("Tag der Zeitumstellung", () => {
    expect(zonedToUtc("2026-03-29", "12:00", TZ).toISOString()).toBe("2026-03-29T10:00:00.000Z");
    expect(zonedToUtc("2026-10-25", "12:00", TZ).toISOString()).toBe("2026-10-25T11:00:00.000Z");
  });
  it("Rückrichtung", () => {
    expect(zonedParts("2026-12-31T23:30:00Z", TZ)).toMatchObject({ date: "2027-01-01", time: "00:30", minutes: 30, weekday: 5 });
  });
});
