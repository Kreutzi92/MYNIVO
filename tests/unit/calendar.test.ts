import { describe, expect, it } from "vitest";
import { buildRRule, conflicts, expand, expandAll, freeSlots } from "@/lib/calendar/recurrence";
import { holidays } from "@/lib/calendar/holidays";
import { parseIcs, toIcs } from "@/lib/calendar/ics";

const ev = (over: Partial<Parameters<typeof expand>[0]> = {}) => ({
  id: "e", starts_at: "2026-01-31T09:00:00.000Z", ends_at: "2026-01-31T10:00:00.000Z", all_day: false, rrule: null, exdates: [], ...over,
});

describe("Wiederholungen", () => {
  it("monatlich am 31. überspringt kurze Monate (RFC 5545)", () => {
    const occ = expand(ev({ rrule: "FREQ=MONTHLY" }), new Date("2026-01-01"), new Date("2026-06-30"));
    expect(occ.map((o) => o.start.toISOString().slice(0, 10))).toEqual(["2026-01-31", "2026-03-31", "2026-05-31"]);
  });
  it("wöchentlich mit BYDAY und COUNT", () => {
    const rule = buildRRule({ freq: "WEEKLY", byday: [1, 3], count: 4 });
    expect(rule).toBe("FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4");
    const occ = expand(ev({ starts_at: "2026-12-14T07:00:00.000Z", ends_at: "2026-12-14T08:00:00.000Z", rrule: rule }), new Date("2026-12-01"), new Date("2027-02-01"));
    expect(occ.map((o) => o.start.toISOString().slice(0, 10))).toEqual(["2026-12-14", "2026-12-16", "2026-12-21", "2026-12-23"]);
  });
  it("Ausnahmen und UNTIL", () => {
    const occ = expand(ev({ starts_at: "2026-12-01T07:00:00.000Z", ends_at: "2026-12-01T08:00:00.000Z", rrule: "FREQ=DAILY;UNTIL=20261205", exdates: ["2026-12-03"] }), new Date("2026-11-01"), new Date("2027-01-01"));
    expect(occ).toHaveLength(4);
  });
  it("erkennt Überschneidungen", () => {
    const occ = expandAll([
      ev({ id: "a", starts_at: "2026-12-17T09:00:00Z", ends_at: "2026-12-17T10:00:00Z" }),
      ev({ id: "b", starts_at: "2026-12-17T09:30:00Z", ends_at: "2026-12-17T11:00:00Z" }),
      ev({ id: "c", starts_at: "2026-12-17T12:00:00Z", ends_at: "2026-12-17T13:00:00Z" }),
    ], new Date("2026-12-17"), new Date("2026-12-18"));
    expect([...conflicts(occ)].sort()).toEqual(["a:2026-12-17", "b:2026-12-17"]);
  });
  it("findet gemeinsame freie Zeit", () => {
    const slots = freeSlots(
      [{ start: new Date("2026-12-17T08:00:00Z"), end: new Date("2026-12-17T16:00:00Z") }],
      new Date("2026-12-17T00:00:00Z"), new Date("2026-12-17T23:00:00Z"), 60,
    );
    // Berlin = UTC+1: Tag 08:00 lokal = 07:00Z; belegt 08:00Z–16:00Z; Tagesende 22:00 lokal = 21:00Z
    expect(slots.map((s) => [s.start.toISOString(), s.end.toISOString()])).toEqual([
      ["2026-12-17T07:00:00.000Z", "2026-12-17T08:00:00.000Z"],
      ["2026-12-17T16:00:00.000Z", "2026-12-17T21:00:00.000Z"],
    ]);
  });
});

describe("Feiertage", () => {
  it("2027 in NRW", () => {
    const h = holidays(2027, "NW");
    expect(h.find((x) => x.name === "Ostermontag")?.date).toBe("2027-03-29");
    expect(h.some((x) => x.name === "Fronleichnam")).toBe(true);
    expect(h.some((x) => x.name === "Reformationstag")).toBe(false);
  });
  it("Buß- und Bettag in Sachsen", () => {
    expect(holidays(2026, "SN").find((x) => x.name === "Buß- und Bettag")?.date).toBe("2026-11-18");
  });
});

describe("ICS", () => {
  it("Export und Re-Import sind verlustfrei", () => {
    const src = [{ uid: "u1", title: "Elternabend, Klasse 3", description: "Raum 12;\nBitte pünktlich", location: "Schule", starts_at: "2026-12-17T17:00:00.000Z", ends_at: "2026-12-17T18:30:00.000Z", all_day: false, rrule: "FREQ=WEEKLY;COUNT=3" },
      { uid: "u2", title: "Urlaub", starts_at: "2026-12-24T00:00:00.000Z", ends_at: "2026-12-26T00:00:00.000Z", all_day: true }];
    const back = parseIcs(toIcs(src));
    expect(back[0]).toMatchObject({ uid: "u1", title: "Elternabend, Klasse 3", description: "Raum 12;\nBitte pünktlich", rrule: "FREQ=WEEKLY;COUNT=3", all_day: false, starts_at: src[0].starts_at });
    expect(back[1]).toMatchObject({ all_day: true, starts_at: "2026-12-24T00:00:00.000Z", ends_at: "2026-12-26T00:00:00.000Z" });
  });
});
