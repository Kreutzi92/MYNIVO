/** Gesetzliche Feiertage in Deutschland je Bundesland (Stand: aktuelle Rechtslage, ohne regionale Sonderfälle wie Augsburger Friedensfest). */
export const STATES: Record<string, string> = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen",
  MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland",
  SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
};

function easter(y: number) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(y, month - 1, day));
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const plus = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

export function holidays(year: number, state: string): { date: string; name: string }[] {
  const e = easter(year);
  const list: { date: string; name: string; states?: string[] }[] = [
    { date: `${year}-01-01`, name: "Neujahr" },
    { date: `${year}-01-06`, name: "Heilige Drei Könige", states: ["BW", "BY", "ST"] },
    { date: `${year}-03-08`, name: "Internationaler Frauentag", states: ["BE", "MV"] },
    { date: iso(plus(e, -2)), name: "Karfreitag" },
    { date: iso(e), name: "Ostersonntag", states: ["BB"] },
    { date: iso(plus(e, 1)), name: "Ostermontag" },
    { date: `${year}-05-01`, name: "Tag der Arbeit" },
    { date: iso(plus(e, 39)), name: "Christi Himmelfahrt" },
    { date: iso(plus(e, 49)), name: "Pfingstsonntag", states: ["BB"] },
    { date: iso(plus(e, 50)), name: "Pfingstmontag" },
    { date: iso(plus(e, 60)), name: "Fronleichnam", states: ["BW", "BY", "HE", "NW", "RP", "SL"] },
    { date: `${year}-08-15`, name: "Mariä Himmelfahrt", states: ["SL"] },
    { date: `${year}-09-20`, name: "Weltkindertag", states: ["TH"] },
    { date: `${year}-10-03`, name: "Tag der Deutschen Einheit" },
    { date: `${year}-10-31`, name: "Reformationstag", states: ["BB", "HB", "HH", "MV", "NI", "SN", "ST", "SH", "TH"] },
    { date: `${year}-11-01`, name: "Allerheiligen", states: ["BW", "BY", "NW", "RP", "SL"] },
    { date: `${year}-12-25`, name: "1. Weihnachtstag" },
    { date: `${year}-12-26`, name: "2. Weihnachtstag" },
  ];
  // Buß- und Bettag (Sachsen): Mittwoch vor dem 23. November
  const nov23 = new Date(Date.UTC(year, 10, 23));
  const back = ((nov23.getUTCDay() - 3 + 7) % 7) || 7;
  list.push({ date: iso(plus(nov23, -back)), name: "Buß- und Bettag", states: ["SN"] });
  return list.filter((h) => !h.states || h.states.includes(state)).map(({ date, name }) => ({ date, name })).sort((a, b) => a.date.localeCompare(b.date));
}
