import { addMonthsIso, contractDates } from "@/lib/finance/contracts";
import { occurrences, type Frequency } from "@/lib/finance/engine";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";

/** Virtueller, schreibgeschützter Kalender: entsteht aus Verträgen & Fahrzeugen, nicht aus Terminen. */
export const DEADLINE_CALENDAR = { id: "fristen", name: "Fristen & Verträge", color: "#F59E0B" } as const;

export type DeadlineContract = {
  id: string; name: string; amount_cents: number; frequency: Frequency; interval_count: number; start_date: string;
  end_date: string | null; active: boolean; contract_end: string | null; notice_months: number | null; vehicle_id: string | null;
};
export type DeadlineVehicle = { id: string; name: string; hu_due: string | null; service_due: string | null };
export type Deadline = { key: string; date: string; title: string; description: string; link: string };

const inRange = (d: string, from: string, to: string) => d >= from && d <= to;

/**
 * Alle Stichtage im Zeitraum [from, to] (ISO-Daten, inklusive):
 * Kündigungsfristen, Vertragsenden, Abbuchungen fahrzeuggebundener Verträge, HU und Service.
 */
export function buildDeadlines(contracts: DeadlineContract[], vehicles: DeadlineVehicle[], from: string, to: string): Deadline[] {
  const vName = new Map(vehicles.map((v) => [v.id, v.name]));
  const out: Deadline[] = [];
  for (const c of contracts) {
    if (!c.active) continue;
    const link = c.vehicle_id ? `/fahrzeuge/${c.vehicle_id}` : "/finanzen/fixkosten";
    const car = c.vehicle_id && vName.get(c.vehicle_id) ? ` (${vName.get(c.vehicle_id)})` : "";
    const d = contractDates(c.contract_end, c.notice_months, from);
    if (d && inRange(d.deadline, from, to)) {
      out.push({ key: `contract-notice:${c.id}:${d.deadline}`, date: d.deadline, title: `Letzter Kündigungstag: ${c.name}${car}`,
        description: `Vertrag verlängert sich sonst zum ${formatDate(d.end)}. Jetzt Angebote vergleichen.`, link });
    }
    // Vertragsende verlängert sich jährlich – jedes Ende im Zeitraum anzeigen
    for (let end = c.contract_end, i = 0; end && end <= to && i < 200; end = addMonthsIso(end, 12), i++) {
      if (end >= from) out.push({ key: `contract-end:${c.id}:${end}`, date: end, title: `Vertrag endet: ${c.name}${car}`, description: "Ohne Kündigung verlängert er sich automatisch um ein Jahr.", link });
    }
    // Abbuchungen nur für Fahrzeugverträge – sonst würde der Kalender mit Miete & Abos überladen
    if (c.vehicle_id) {
      for (const due of occurrences({ ...c, amount_cents: c.amount_cents }, from, to, 60)) {
        out.push({ key: `contract-due:${c.id}:${due}`, date: due, title: `${c.name}${car}: ${formatCents(Math.abs(c.amount_cents))}`, description: "Abbuchung laut Fixkosten.", link });
      }
    }
  }
  for (const v of vehicles) {
    if (v.hu_due && inRange(v.hu_due, from, to)) out.push({ key: `hu:${v.id}:${v.hu_due}`, date: v.hu_due, title: `HU fällig: ${v.name}`, description: "Hauptuntersuchung bis Monatsende.", link: `/fahrzeuge/${v.id}` });
    if (v.service_due && inRange(v.service_due, from, to)) out.push({ key: `service:${v.id}:${v.service_due}`, date: v.service_due, title: `Service fällig: ${v.name}`, description: "Inspektion laut Serviceheft.", link: `/fahrzeuge/${v.id}` });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
