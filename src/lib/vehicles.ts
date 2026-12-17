import { addDays, diffDays, type ISODate } from "./dates";

export const FUEL_LABEL = { petrol: "Benzin", diesel: "Diesel", electric: "Elektro", hybrid: "Hybrid", plugin_hybrid: "Plug-in-Hybrid", lpg: "Autogas (LPG)", cng: "Erdgas (CNG)" } as const;
export const MAINT_LABEL = { inspection: "Inspektion", hu: "HU/AU", repair: "Reparatur", tires: "Reifen", oil: "Ölwechsel", other: "Sonstiges" } as const;
export type FuelType = keyof typeof FUEL_LABEL;

export type FuelEntry = { filled_on: ISODate; odometer_km: number; liters: number | null; kwh: number | null; total_cents: number; full_tank: boolean };

/**
 * Verbrauch nach Volltank-Methode: Zwischen zwei Volltankungen zählt alles,
 * was nach der ersten getankt wurde (inkl. Teilbetankungen), geteilt durch die Strecke.
 * Liefert pro Intervall { from, to, km, per100 } – Einheit l oder kWh je 100 km.
 */
export function consumptionIntervals(entries: FuelEntry[], unit: "l" | "kwh") {
  const sorted = [...entries].sort((a, b) => a.odometer_km - b.odometer_km || a.filled_on.localeCompare(b.filled_on));
  const out: { from: ISODate; to: ISODate; km: number; amount: number; per100: number }[] = [];
  let anchor: FuelEntry | null = null;
  let sum = 0;
  for (const e of sorted) {
    const amt = (unit === "l" ? e.liters : e.kwh) ?? 0;
    if (!anchor) {
      if (e.full_tank) { anchor = e; sum = 0; }
      continue;
    }
    sum += amt;
    if (e.full_tank) {
      const km = e.odometer_km - anchor.odometer_km;
      if (km > 0 && sum > 0) out.push({ from: anchor.filled_on, to: e.filled_on, km, amount: sum, per100: (sum / km) * 100 });
      anchor = e;
      sum = 0;
    }
  }
  return out;
}

/** Durchschnittsverbrauch über alle vollständigen Intervalle (gewichtet nach Strecke). */
export function averageConsumption(entries: FuelEntry[], unit: "l" | "kwh") {
  const iv = consumptionIntervals(entries, unit);
  const km = iv.reduce((s, i) => s + i.km, 0);
  return km > 0 ? (iv.reduce((s, i) => s + i.amount, 0) / km) * 100 : null;
}

/** Aktueller Kilometerstand: höchster bekannter Wert. */
export function currentOdometer(initial: number, readings: (number | null | undefined)[]) {
  return Math.max(initial, ...readings.filter((r): r is number => typeof r === "number"));
}

/**
 * Kosten pro km in einem Zeitraum: Kraftstoff + Wartung + anteilige Fixkosten (Versicherung, Steuer).
 * null, wenn im Zeitraum keine Strecke bekannt ist.
 */
export function costPerKm(opts: {
  from: ISODate; to: ISODate; fuel: { filled_on: ISODate; total_cents: number; odometer_km: number }[];
  maintenance: { done_on: ISODate; cost_cents: number }[]; yearlyFixedCents: number; kmDriven: number;
}) {
  if (opts.kmDriven <= 0) return null;
  const inRange = (d: ISODate) => d >= opts.from && d <= opts.to;
  const fuel = opts.fuel.filter((f) => inRange(f.filled_on)).reduce((s, f) => s + f.total_cents, 0);
  const maint = opts.maintenance.filter((m) => inRange(m.done_on)).reduce((s, m) => s + m.cost_cents, 0);
  const days = diffDays(opts.from, opts.to) + 1;
  const fixed = Math.round((opts.yearlyFixedCents * days) / 365);
  const total = fuel + maint + fixed;
  return { total, fuel, maint, fixed, perKmCents: total / opts.kmDriven };
}

/** Fälligkeits-Status für HU/Service. */
export function dueStatus(due: ISODate | null, today: ISODate): "overdue" | "soon" | "ok" | null {
  if (!due) return null;
  if (due < today) return "overdue";
  if (due <= addDays(today, 60)) return "soon";
  return "ok";
}
