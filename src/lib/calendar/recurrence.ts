/**
 * Minimaler, getesteter RRULE-Subset (RFC 5545):
 * FREQ=DAILY|WEEKLY|MONTHLY|YEARLY; INTERVAL; COUNT; UNTIL=YYYYMMDD; BYDAY=MO,TU,... (nur WEEKLY)
 */
export interface EventLike {
  id: string;
  starts_at: string; // ISO timestamp
  ends_at: string;
  all_day: boolean;
  rrule: string | null;
  exdates?: string[] | null;
}
export interface Occurrence<E extends EventLike> { event: E; start: Date; end: Date; key: string }

const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];

export function parseRRule(rrule: string) {
  const parts = Object.fromEntries(rrule.split(";").map((p) => p.split("=") as [string, string]));
  const until = parts.UNTIL ? new Date(Date.UTC(+parts.UNTIL.slice(0, 4), +parts.UNTIL.slice(4, 6) - 1, +parts.UNTIL.slice(6, 8), 23, 59, 59)) : null;
  return {
    freq: parts.FREQ as "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY",
    interval: Math.max(1, Number(parts.INTERVAL ?? 1)),
    count: parts.COUNT ? Number(parts.COUNT) : null,
    until,
    byday: parts.BYDAY ? parts.BYDAY.split(",").map((d) => DAYS.indexOf(d.slice(-2))).filter((d) => d >= 0) : null,
  };
}

export function buildRRule(o: { freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"; interval?: number; until?: string | null; count?: number | null; byday?: number[] | null }) {
  let s = `FREQ=${o.freq}`;
  if (o.interval && o.interval > 1) s += `;INTERVAL=${o.interval}`;
  if (o.byday?.length && o.freq === "WEEKLY") s += `;BYDAY=${o.byday.map((d) => DAYS[d]).join(",")}`;
  if (o.count) s += `;COUNT=${o.count}`;
  else if (o.until) s += `;UNTIL=${o.until.replaceAll("-", "")}`;
  return s;
}

function addMonthsKeepDay(d: Date, months: number): Date | null {
  const r = new Date(d);
  const day = d.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const dim = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  if (day > dim) return null; // RFC: ungültige Tage (z. B. 31.) werden übersprungen
  r.setUTCDate(day);
  return r;
}

export function expand<E extends EventLike>(e: E, from: Date, to: Date, max = 500): Occurrence<E>[] {
  const start = new Date(e.starts_at);
  const end = new Date(e.ends_at);
  const dur = end.getTime() - start.getTime();
  const ex = new Set(e.exdates ?? []);
  const out: Occurrence<E>[] = [];
  const push = (s: Date) => {
    const key = s.toISOString().slice(0, 10);
    if (ex.has(key)) return;
    const en = new Date(s.getTime() + dur);
    if (en >= from && s <= to) out.push({ event: e, start: s, end: en, key: `${e.id}:${key}` });
  };
  if (!e.rrule) {
    push(start);
    return out;
  }
  const r = parseRRule(e.rrule);
  let n = 0;
  const stop = (d: Date) => (r.until && d > r.until) || d > to || (r.count !== null && n >= r.count);
  if (r.freq === "WEEKLY" && r.byday?.length) {
    const weekStart = new Date(start);
    weekStart.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7)); // Montag
    for (let w = 0; w < 2000; w += r.interval) {
      let done = false;
      for (const day of [...r.byday].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))) {
        const d = new Date(weekStart);
        d.setUTCDate(weekStart.getUTCDate() + w * 7 + ((day + 6) % 7));
        d.setUTCHours(start.getUTCHours(), start.getUTCMinutes(), 0, 0);
        if (d < start) continue;
        if (stop(d)) { done = true; break; }
        n++;
        push(d);
        if (out.length >= max) return out;
      }
      if (done) break;
    }
    return out;
  }
  for (let i = 0; i < 5000; i++) {
    let d: Date | null;
    if (r.freq === "DAILY") d = new Date(start.getTime() + i * r.interval * 86400000);
    else if (r.freq === "WEEKLY") d = new Date(start.getTime() + i * r.interval * 7 * 86400000);
    else if (r.freq === "MONTHLY") d = addMonthsKeepDay(start, i * r.interval);
    else d = addMonthsKeepDay(start, i * r.interval * 12);
    if (d === null) continue;
    if (stop(d)) break;
    n++;
    push(d);
    if (out.length >= max) break;
  }
  return out;
}

export function expandAll<E extends EventLike>(events: E[], from: Date, to: Date) {
  return events.flatMap((e) => expand(e, from, to)).sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Überschneidungen zwischen Terminen (für Konflikt-Hinweise). */
export function conflicts<E extends EventLike>(occ: Occurrence<E>[]) {
  const timed = occ.filter((o) => !o.event.all_day);
  const res = new Set<string>();
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length && timed[j].start < timed[i].end; j++) {
      res.add(timed[i].key);
      res.add(timed[j].key);
    }
  }
  return res;
}

/**
 * Gemeinsame freie Zeitfenster innerhalb von Tagesgrenzen (z. B. 8–22 Uhr),
 * basierend auf belegten Intervallen aller Personen.
 */
export function freeSlots(busy: { start: Date; end: Date }[], from: Date, to: Date, minMinutes = 60, dayStartH = 8, dayEndH = 22, tz = "Europe/Berlin") {
  const sorted = [...busy].sort((a, b) => a.start.getTime() - b.start.getTime());
  const merged: { start: Date; end: Date }[] = [];
  for (const b of sorted) {
    const last = merged[merged.length - 1];
    if (last && b.start <= last.end) last.end = new Date(Math.max(last.end.getTime(), b.end.getTime()));
    else merged.push({ start: new Date(b.start), end: new Date(b.end) });
  }
  const slots: { start: Date; end: Date }[] = [];
  const offset = (d: Date) => {
    const local = new Date(d.toLocaleString("en-US", { timeZone: tz }));
    const utc = new Date(d.toLocaleString("en-US", { timeZone: "UTC" }));
    return local.getTime() - utc.getTime();
  };
  for (let day = new Date(from); day < to; day = new Date(day.getTime() + 86400000)) {
    const base = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate()));
    const off = offset(base);
    let cursor = new Date(base.getTime() + dayStartH * 3600000 - off);
    const dayEnd = new Date(base.getTime() + dayEndH * 3600000 - off);
    if (cursor < from) cursor = new Date(from);
    for (const b of merged) {
      if (b.end <= cursor || b.start >= dayEnd) continue;
      if (b.start > cursor && b.start.getTime() - cursor.getTime() >= minMinutes * 60000) slots.push({ start: cursor, end: new Date(Math.min(b.start.getTime(), dayEnd.getTime())) });
      if (b.end > cursor) cursor = new Date(b.end);
    }
    if (dayEnd.getTime() - cursor.getTime() >= minMinutes * 60000) slots.push({ start: cursor, end: dayEnd });
  }
  return slots;
}
