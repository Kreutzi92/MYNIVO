import { addDays, diffDays, fromISO, type ISODate } from "./dates";

// ---------------------------------------------------------------------------
// Gewohnheiten
// ---------------------------------------------------------------------------
export type Frequency = "daily" | "weekly" | "monthly";
export const FREQUENCY_LABEL: Record<Frequency, string> = { daily: "täglich", weekly: "pro Woche", monthly: "pro Monat" };
export const PERIOD_NOUN: Record<Frequency, [string, string]> = { daily: ["Tag", "Tage"], weekly: ["Woche", "Wochen"], monthly: ["Monat", "Monate"] };

/** Schlüssel der Periode, in die ein Datum fällt (Woche beginnt am weekStart, 1 = Montag). */
export function periodKey(date: ISODate, f: Frequency, weekStart = 1): string {
  if (f === "daily") return date;
  if (f === "monthly") return date.slice(0, 7);
  const dow = fromISO(date).getUTCDay();
  return addDays(date, -((dow - weekStart + 7) % 7));
}

/** Vorherige Periode (als Schlüssel). */
export function previousPeriod(key: string, f: Frequency): string {
  if (f === "daily") return addDays(key, -1);
  if (f === "weekly") return addDays(key, -7);
  const [y, m] = key.split("-").map(Number);
  const t = y * 12 + (m - 1) - 1;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

/** Summe der Zählungen pro Periode. */
export function countsByPeriod(entries: { entry_date: ISODate; count: number }[], f: Frequency, weekStart = 1) {
  const m = new Map<string, number>();
  for (const e of entries) {
    const k = periodKey(e.entry_date, f, weekStart);
    m.set(k, (m.get(k) ?? 0) + e.count);
  }
  return m;
}

/**
 * Aktuelle Serie in Perioden. Die laufende Periode zählt mit, sobald das Ziel
 * erreicht ist – ist sie noch offen, bricht die Serie dadurch aber nicht ab.
 */
export function currentStreak(entries: { entry_date: ISODate; count: number }[], f: Frequency, target: number, today: ISODate, weekStart = 1) {
  const counts = countsByPeriod(entries, f, weekStart);
  let key = periodKey(today, f, weekStart);
  let streak = 0;
  if ((counts.get(key) ?? 0) >= target) streak++;
  key = previousPeriod(key, f);
  for (let i = 0; i < 2000 && (counts.get(key) ?? 0) >= target; i++) {
    streak++;
    key = previousPeriod(key, f);
  }
  return streak;
}

/** Längste Serie überhaupt. */
export function bestStreak(entries: { entry_date: ISODate; count: number }[], f: Frequency, target: number, weekStart = 1) {
  const counts = countsByPeriod(entries, f, weekStart);
  const done = [...counts.entries()].filter(([, c]) => c >= target).map(([k]) => k).sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const k of done) {
    run = prev !== null && previousPeriod(k, f) === prev ? run + 1 : 1;
    best = Math.max(best, run);
    prev = k;
  }
  return best;
}

/** Anteil erfüllter Tage der letzten n Tage (nur für tägliche Gewohnheiten sinnvoll). */
export function completionRate(entries: { entry_date: ISODate; count: number }[], target: number, today: ISODate, days = 30, since?: ISODate) {
  const counts = countsByPeriod(entries, "daily");
  const start = since && since > addDays(today, -days + 1) ? since : addDays(today, -days + 1);
  const total = diffDays(start, today) + 1;
  if (total <= 0) return 0;
  let ok = 0;
  for (let i = 0; i < total; i++) if ((counts.get(addDays(start, i)) ?? 0) >= target) ok++;
  return ok / total;
}

// ---------------------------------------------------------------------------
// Ziele
// ---------------------------------------------------------------------------
export const GOAL_CATEGORY_LABEL = { health: "Gesundheit", finance: "Finanzen", family: "Familie", career: "Beruf", personal: "Persönlich", other: "Sonstiges" } as const;
export const GOAL_STATUS_LABEL = { active: "Aktiv", achieved: "Erreicht", paused: "Pausiert", abandoned: "Aufgegeben" } as const;

/** Fortschritt 0–100 %, auch für fallende Ziele (z. B. Gewicht 90 → 80). */
export function goalProgress(start: number, current: number, target: number) {
  if (target === start) return 0;
  const p = ((current - start) / (target - start)) * 100;
  return Math.max(0, Math.min(100, p));
}

/**
 * Liegt das Ziel im Plan? Vergleicht den Fortschritt mit der verstrichenen Zeit.
 * null, wenn kein Zieldatum gesetzt ist.
 */
export function goalPace(startDate: ISODate, targetDate: ISODate | null, progressPct: number, today: ISODate) {
  if (!targetDate) return null;
  const total = diffDays(startDate, targetDate);
  if (total <= 0) return null;
  const elapsed = Math.min(total, Math.max(0, diffDays(startDate, today)));
  const expected = (elapsed / total) * 100;
  const daysLeft = diffDays(today, targetDate);
  return { expected, daysLeft, onTrack: progressPct + 5 >= expected };
}
