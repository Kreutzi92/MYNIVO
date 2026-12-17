/**
 * Kalenderdaten als ISO-Strings "YYYY-MM-DD". Berechnungen in UTC,
 * damit Sommerzeitwechsel keine Tage verschieben.
 */
export type ISODate = string;

export function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}
export function fromISO(s: ISODate): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function addDays(s: ISODate, n: number): ISODate {
  const d = fromISO(s);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}
export function daysInMonth(year: number, month0: number) {
  return new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
}
/** Addiert Monate und klemmt auf das Monatsende (31.01. + 1 Monat = 28./29.02.). */
export function addMonthsClamped(s: ISODate, months: number, anchorDay?: number): ISODate {
  const d = fromISO(s);
  const day = anchorDay ?? d.getUTCDate();
  const total = d.getUTCFullYear() * 12 + d.getUTCMonth() + months;
  const y = Math.floor(total / 12);
  const m = total - y * 12;
  return toISO(new Date(Date.UTC(y, m, Math.min(day, daysInMonth(y, m)))));
}
export function diffDays(a: ISODate, b: ISODate) {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}
export function todayIn(timeZone = "Europe/Berlin", now = new Date()): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/**
 * Finanzmonat mit individuellem Starttag (z. B. Gehaltseingang am 25.).
 * Liefert [start, end] inklusive.
 */
export function financeMonth(today: ISODate, startDay = 1): { start: ISODate; end: ISODate } {
  const d = fromISO(today);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const clampedStart = (yy: number, mm: number) =>
    toISO(new Date(Date.UTC(yy, mm, Math.min(startDay, daysInMonth(yy, mm)))));
  let start = clampedStart(y, m);
  if (today < start) start = addMonthsClamped(start, -1, startDay);
  const nextStart = addMonthsClamped(start, 1, startDay);
  return { start, end: addDays(nextStart, -1) };
}

export function periodRange(
  period: "weekly" | "monthly" | "yearly" | "custom",
  today: ISODate,
  opts: { weekStart?: number; monthStartDay?: number; start?: ISODate | null; end?: ISODate | null } = {},
): { start: ISODate; end: ISODate } {
  if (period === "custom") return { start: opts.start ?? today, end: opts.end ?? today };
  if (period === "monthly") return financeMonth(today, opts.monthStartDay ?? 1);
  if (period === "yearly") {
    const y = today.slice(0, 4);
    return { start: `${y}-01-01`, end: `${y}-12-31` };
  }
  const ws = opts.weekStart ?? 1;
  const dow = fromISO(today).getUTCDay();
  const back = (dow - ws + 7) % 7;
  const start = addDays(today, -back);
  return { start, end: addDays(start, 6) };
}

const dateFmt = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
export function formatDate(s: ISODate) {
  return dateFmt.format(fromISO(s));
}

/** Alter in Jahren am Stichtag. */
export function ageOn(birthday: ISODate, today: ISODate) {
  const [by, bm, bd] = birthday.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

/** Tage bis zum nächsten Geburtstag (0 = heute). 29.02. wird in Nicht-Schaltjahren am 28.02. gefeiert. */
export function daysUntilBirthday(birthday: ISODate, today: ISODate) {
  const [, bm, bd] = birthday.split("-").map(Number);
  const y = Number(today.slice(0, 4));
  const on = (year: number) => `${year}-${String(bm).padStart(2, "0")}-${String(Math.min(bd, daysInMonth(year, bm - 1))).padStart(2, "0")}`;
  const d = diffDays(today, on(y));
  return d >= 0 ? d : diffDays(today, on(y + 1));
}
