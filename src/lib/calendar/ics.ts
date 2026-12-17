/** ICS-Import/-Export (RFC 5545, gängige Felder). */
export interface IcsEvent {
  uid: string; title: string; description?: string | null; location?: string | null;
  starts_at: string; ends_at: string; all_day: boolean; rrule?: string | null;
}

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const unesc = (s: string) => s.replace(/\\n/gi, "\n").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\");
const fmtUtc = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const fmtDate = (iso: string) => iso.slice(0, 10).replace(/-/g, "");

function fold(line: string) {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = " " + rest.slice(74); }
  out.push(rest);
  return out.join("\r\n");
}

export function toIcs(events: IcsEvent[], calName = "MYNIVO") {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MYNIVO//DE", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(calName)}`];
  const stamp = fmtUtc(new Date().toISOString());
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp}`, fold(`SUMMARY:${esc(e.title)}`));
    if (e.all_day) {
      const endExclusive = new Date(new Date(e.ends_at).getTime() + 86400000).toISOString();
      lines.push(`DTSTART;VALUE=DATE:${fmtDate(e.starts_at)}`, `DTEND;VALUE=DATE:${fmtDate(endExclusive)}`);
    } else {
      lines.push(`DTSTART:${fmtUtc(e.starts_at)}`, `DTEND:${fmtUtc(e.ends_at)}`);
    }
    if (e.description) lines.push(fold(`DESCRIPTION:${esc(e.description)}`));
    if (e.location) lines.push(fold(`LOCATION:${esc(e.location)}`));
    if (e.rrule) lines.push(`RRULE:${e.rrule}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function parseIcsDate(value: string, params: string): { iso: string; allDay: boolean } {
  if (params.includes("VALUE=DATE") || /^\d{8}$/.test(value)) {
    return { iso: `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T00:00:00.000Z`, allDay: true };
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/);
  if (!m) throw new Error("Ungültiges Datum");
  const [, y, mo, d, h, mi, s, z] = m;
  if (z) return { iso: new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s)).toISOString(), allDay: false };
  // Lokale Zeit (TZID) – als Europe/Berlin interpretiert
  const guess = new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  const local = new Date(guess.toLocaleString("en-US", { timeZone: "Europe/Berlin" }));
  const utc = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return { iso: new Date(guess.getTime() - (local.getTime() - utc.getTime())).toISOString(), allDay: false };
}

export function parseIcs(text: string, max = 2000): IcsEvent[] {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const out: IcsEvent[] = [];
  let cur: Record<string, { v: string; p: string }> | null = null;
  for (const raw of unfolded.split(/\r?\n/)) {
    if (raw === "BEGIN:VEVENT") { cur = {}; continue; }
    if (raw === "END:VEVENT" && cur) {
      try {
        if (cur.DTSTART && cur.SUMMARY) {
          const s = parseIcsDate(cur.DTSTART.v, cur.DTSTART.p);
          let e = cur.DTEND ? parseIcsDate(cur.DTEND.v, cur.DTEND.p) : s;
          if (s.allDay && cur.DTEND) e = { iso: new Date(new Date(e.iso).getTime() - 86400000).toISOString(), allDay: true };
          const rr = cur.RRULE?.v ?? null;
          out.push({
            uid: (cur.UID?.v ?? crypto.randomUUID()).slice(0, 255),
            title: unesc(cur.SUMMARY.v).slice(0, 200),
            description: cur.DESCRIPTION ? unesc(cur.DESCRIPTION.v).slice(0, 4000) : null,
            location: cur.LOCATION ? unesc(cur.LOCATION.v).slice(0, 200) : null,
            starts_at: s.iso,
            ends_at: e.iso < s.iso ? s.iso : e.iso,
            all_day: s.allDay,
            rrule: rr && /^(FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY))(;[A-Z]+=[A-Z0-9,+-]+)*$/.test(rr) ? rr : null,
          });
        }
      } catch { /* ungültiges Ereignis überspringen */ }
      cur = null;
      if (out.length >= max) break;
      continue;
    }
    if (!cur) continue;
    const idx = raw.indexOf(":");
    if (idx < 0) continue;
    const [name, ...params] = raw.slice(0, idx).split(";");
    cur[name.toUpperCase()] = { v: raw.slice(idx + 1), p: params.join(";").toUpperCase() };
  }
  return out;
}
