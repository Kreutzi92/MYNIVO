import { describe, expect, it } from "vitest";
import { buildDeadlines, type DeadlineContract } from "@/lib/calendar/deadlines";

const base: DeadlineContract = {
  id: "c1", name: "Kfz-Versicherung", amount_cents: -60000, frequency: "yearly", interval_count: 1, start_date: "2027-01-01",
  end_date: null, active: true, contract_end: "2026-12-31", notice_months: 1, vehicle_id: "v1",
};
const car = { id: "v1", name: "Familienauto", hu_due: "2026-11-30", service_due: null };

describe("buildDeadlines", () => {
  it("zeigt den letzten Kündigungstag, das Vertragsende und HU im Zeitraum", () => {
    const d = buildDeadlines([base], [car], "2026-11-01", "2026-12-31");
    expect(d.map((x) => x.key)).toEqual(["hu:v1:2026-11-30", "contract-notice:c1:2026-11-30", "contract-end:c1:2026-12-31"]);
    expect(d[1].title).toBe("Letzter Kündigungstag: Kfz-Versicherung (Familienauto)");
    expect(d[1].link).toBe("/fahrzeuge/v1");
  });

  it("rollt verpasste Fristen ins nächste Jahr und zeigt Fahrzeug-Abbuchungen", () => {
    const d = buildDeadlines([base], [car], "2026-12-15", "2027-01-31");
    expect(d.map((x) => x.key)).toEqual(["contract-end:c1:2026-12-31", "contract-due:c1:2027-01-01"]);
  });

  it("listet Abbuchungen nicht fahrzeuggebundener Verträge nicht, verlinkt auf Fixkosten", () => {
    const d = buildDeadlines([{ ...base, vehicle_id: null, name: "Handy" }], [], "2026-11-01", "2027-01-31");
    expect(d.every((x) => !x.key.startsWith("contract-due"))).toBe(true);
    expect(d[0].link).toBe("/finanzen/fixkosten");
  });

  it("ignoriert inaktive Verträge", () => {
    expect(buildDeadlines([{ ...base, active: false }], [], "2026-01-01", "2027-12-31")).toEqual([]);
  });
});
