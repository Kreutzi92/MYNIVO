/** Einkaufslogik ohne Abhängigkeiten – deterministisch und testbar. */

export const SHOP_CATEGORIES = [
  { id: "obst_gemuese", label: "Obst & Gemüse" },
  { id: "backwaren", label: "Brot & Backwaren" },
  { id: "kuehlregal", label: "Milch & Kühlregal" },
  { id: "fleisch_fisch", label: "Fleisch & Fisch" },
  { id: "tiefkuehl", label: "Tiefkühl" },
  { id: "vorrat", label: "Vorrat & Konserven" },
  { id: "suesses", label: "Süßes & Snacks" },
  { id: "getraenke", label: "Getränke" },
  { id: "drogerie", label: "Drogerie & Hygiene" },
  { id: "haushalt", label: "Haushalt & Putzen" },
  { id: "baby", label: "Baby & Kind" },
  { id: "tier", label: "Tierbedarf" },
  { id: "sonstiges", label: "Sonstiges" },
] as const;
export type ShopCategory = (typeof SHOP_CATEGORIES)[number]["id"];
export const CATEGORY_LABEL: Record<string, string> = Object.fromEntries(SHOP_CATEGORIES.map((c) => [c.id, c.label]));
export const CATEGORY_ORDER: Record<string, number> = Object.fromEntries(SHOP_CATEGORIES.map((c, i) => [c.id, i]));

const KEYWORDS: [ShopCategory, string[]][] = [
  ["obst_gemuese", ["apfel", "äpfel", "banane", "birne", "tomate", "gurke", "salat", "kartoffel", "zwiebel", "knoblauch", "paprika", "möhre", "karotte", "zitrone", "orange", "beere", "traube", "brokkoli", "zucchini", "avocado", "pilz", "champignon", "spinat", "obst", "gemüse", "kräuter", "petersilie", "lauch", "kiwi", "mango"]],
  ["backwaren", ["brot", "brötchen", "toast", "baguette", "croissant", "brezel", "kuchen", "semmel"]],
  ["kuehlregal", ["milch", "joghurt", "käse", "butter", "quark", "sahne", "ei", "eier", "frischkäse", "schmand", "mozzarella", "margarine", "pudding"]],
  ["fleisch_fisch", ["hähnchen", "huhn", "rind", "schwein", "hack", "wurst", "schinken", "salami", "lachs", "fisch", "thunfisch", "fleisch", "steak", "pute"]],
  ["tiefkuehl", ["tk", "tiefkühl", "pizza", "eis", "pommes", "fischstäbchen"]],
  ["vorrat", ["nudel", "spaghetti", "reis", "mehl", "zucker", "salz", "öl", "essig", "konserve", "dose", "linsen", "bohnen", "müsli", "haferflocken", "honig", "marmelade", "kaffee", "tee", "gewürz", "pfeffer", "senf", "ketchup", "brühe", "tomatenmark", "passierte"]],
  ["suesses", ["schokolade", "chips", "keks", "gummibär", "süßigkeit", "nüsse", "riegel", "snack"]],
  ["getraenke", ["wasser", "saft", "cola", "limo", "bier", "wein", "sprudel", "schorle", "getränk"]],
  ["drogerie", ["zahnpasta", "zahnbürste", "shampoo", "duschgel", "seife", "deo", "creme", "toilettenpapier", "klopapier", "taschentuch", "rasier", "binden", "tampon", "watte", "pflaster"]],
  ["haushalt", ["spülmittel", "waschmittel", "müllbeutel", "schwamm", "reiniger", "küchenrolle", "alufolie", "frischhaltefolie", "spültabs", "batterie", "glühbirne"]],
  ["baby", ["windel", "feuchttücher", "babybrei", "pre-milch", "schnuller"]],
  ["tier", ["katzenfutter", "hundefutter", "katzenstreu", "leckerli", "tierfutter"]],
];

/** Ordnet einen Artikelnamen einer Abteilung zu (Wortanfang, längster Treffer gewinnt). */
export function guessCategory(name: string): ShopCategory {
  const n = name.toLowerCase();
  const words = n.split(/[\s,.-]+/).filter(Boolean);
  let best: { cat: ShopCategory; len: number } | null = null;
  for (const [cat, kws] of KEYWORDS) {
    for (const kw of kws) {
      const hit = kw.length <= 3 ? words.includes(kw) : words.some((w) => w.startsWith(kw) || (kw.length >= 4 && w.includes(kw)));
      if (hit && (!best || kw.length > best.len)) best = { cat, len: kw.length };
    }
  }
  return best?.cat ?? "sonstiges";
}

const UNITS: Record<string, string> = {
  g: "g", gr: "g", gramm: "g", kg: "kg", kilo: "kg", l: "l", liter: "l", ml: "ml",
  stk: "Stk.", "stk.": "Stk.", stück: "Stk.", st: "Stk.", pck: "Pck.", "pck.": "Pck.", packung: "Pck.", packungen: "Pck.",
  dose: "Dose", dosen: "Dose", fl: "Fl.", "fl.": "Fl.", flasche: "Fl.", flaschen: "Fl.", bund: "Bund", becher: "Becher", glas: "Glas", gläser: "Glas", netz: "Netz", kiste: "Kiste",
};

export interface ParsedItem { name: string; quantity: number; unit: string | null }

/**
 * Schnelleingabe: "2 kg Äpfel", "Äpfel 2kg", "3x Milch", "Milch x3", "500g Hack", "1,5 l Saft".
 */
export function parseItem(input: string): ParsedItem | null {
  let s = input.trim().replace(/\s+/g, " ");
  if (!s) return null;
  const num = "(\\d+(?:[.,]\\d+)?)";
  const unitAlt = Object.keys(UNITS).sort((a, b) => b.length - a.length).map((u) => u.replace(".", "\\.")).join("|");
  const front = new RegExp(`^${num}(?:\\s*x\\s*|\\s*(${unitAlt})(?=\\s|$)\\s*|\\s+)(.+)$`, "i");
  const back = new RegExp(`^(.+?)\\s+(?:x\\s*)?${num}\\s*(${unitAlt})?\\.?$`, "i");
  let m = s.match(front);
  let quantity = 1;
  let unit: string | null = null;
  if (m && m[3]) {
    quantity = Number(m[1].replace(",", "."));
    unit = m[2] ? UNITS[m[2].toLowerCase()] : null;
    s = m[3];
  } else if ((m = s.match(back))) {
    s = m[1];
    quantity = Number(m[2].replace(",", "."));
    unit = m[3] ? UNITS[m[3].toLowerCase()] : null;
  }
  s = s.trim();
  if (!s || !(quantity > 0) || quantity > 9999) return s ? { name: capitalize(s.slice(0, 120)), quantity: 1, unit: null } : null;
  return { name: capitalize(s.slice(0, 120)), quantity, unit };
}

function capitalize(s: string) {
  return s.charAt(0).toLocaleUpperCase("de-DE") + s.slice(1);
}

export function formatQty(q: number, unit: string | null) {
  const n = Number(q);
  const txt = n.toLocaleString("de-DE", { maximumFractionDigits: 3 });
  if (!unit) return n === 1 ? "" : `${txt}×`;
  return `${txt} ${unit}`;
}

/** Summe der geschätzten bzw. tatsächlichen Preise (Preis gilt je Position). */
export function estimateTotal(items: { checked: boolean; est_price_cents: number | null; actual_price_cents: number | null }[], onlyChecked = false) {
  return items.filter((i) => !onlyChecked || i.checked).reduce((s, i) => s + (i.actual_price_cents ?? i.est_price_cents ?? 0), 0);
}
