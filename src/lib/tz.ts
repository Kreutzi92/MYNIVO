/** Zeitzonen-Helfer ohne Abhängigkeiten (Intl). Termine werden als UTC gespeichert, lokal angezeigt. */

export function tzOffsetMs(at: Date, tz: string): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(at).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour % 24, +parts.minute, +parts.second);
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Lokales Datum + Uhrzeit in einer Zeitzone → UTC-Date (DST-sicher). */
export function zonedToUtc(date: string, time: string, tz: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time || "00:00").split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let off = tzOffsetMs(new Date(guess), tz);
  let utc = guess - off;
  const off2 = tzOffsetMs(new Date(utc), tz);
  if (off2 !== off) { off = off2; utc = guess - off; }
  return new Date(utc);
}

/** UTC-Zeitpunkt → lokale Teile (Datum YYYY-MM-DD, Uhrzeit HH:MM, Minuten seit Mitternacht, Wochentag 0=So). */
export function zonedParts(at: Date | string, tz: string) {
  const d = typeof at === "string" ? new Date(at) : at;
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  const hour = +p.hour % 24;
  return {
    date: `${p.year}-${p.month}-${p.day}`,
    time: `${String(hour).padStart(2, "0")}:${p.minute}`,
    minutes: hour * 60 + +p.minute,
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(p.weekday),
  };
}

/** Beginn des lokalen Tages als UTC-Date. */
export function startOfZonedDay(date: string, tz: string) {
  return zonedToUtc(date, "00:00", tz);
}

export function formatTime(at: Date | string, tz: string) {
  return zonedParts(at, tz).time;
}

const dtFmt = new Map<string, Intl.DateTimeFormat>();
/** „17.12.2026, 14:05“ in der Zeitzone des Nutzers. */
export function formatDateTime(at: Date | string, tz = "Europe/Berlin") {
  let f = dtFmt.get(tz);
  if (!f) { f = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: tz }); dtFmt.set(tz, f); }
  return f.format(typeof at === "string" ? new Date(at) : at);
}
