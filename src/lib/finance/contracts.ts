/**
 * Verträge (Fixkosten mit Laufzeit): nächstes Vertragsende und Kündigungsstichtag.
 * Spiegelt public.contract_cancel_deadline in der Datenbank – Verträge verlängern sich
 * üblicherweise automatisch um ein Jahr, wenn nicht rechtzeitig gekündigt wird.
 */

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Monate addieren (negativ = abziehen), Tag am Monatsende abschneiden – wie Postgres. */
export function addMonthsIso(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12), nm = (total % 12) + 1;
  return iso(ny, nm, Math.min(d, daysIn(ny, nm)));
}

export type ContractDates = { end: string; deadline: string; days_left: number };

/** Nächstes Vertragsende, dessen Kündigungsstichtag noch nicht vorbei ist. */
export function contractDates(contractEnd: string | null, noticeMonths: number | null, today: string): ContractDates | null {
  if (!contractEnd || noticeMonths == null) return null;
  let end = contractEnd;
  for (let i = 0; i < 100; i++) {
    const deadline = addMonthsIso(end, -noticeMonths);
    if (deadline >= today) {
      const days = Math.round((Date.parse(`${deadline}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
      return { end, deadline, days_left: days };
    }
    end = addMonthsIso(end, 12);
  }
  return null;
}

/** „3 Monate“, „1 Jahr“, „6 Wochen“ → Monate (aufgerundet); sonst null. */
export function parseNoticeMonths(text: string | null | undefined): number | null {
  const m = /^\s*(\d+)\s*(monat|jahr|woche)/i.exec(text ?? "");
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  return Math.min(36, unit === "jahr" ? n * 12 : unit === "woche" ? Math.ceil(n / 4) : n);
}

export const noticeLabel = (months: number | null) =>
  months == null ? null : months === 0 ? "jederzeit" : months % 12 === 0 ? `${months / 12} ${months === 12 ? "Jahr" : "Jahre"}` : `${months} ${months === 1 ? "Monat" : "Monate"}`;
