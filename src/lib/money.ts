/**
 * Geldbeträge werden ausschließlich als ganzzahlige Cent (number, sicher bis 2^53)
 * verarbeitet. Keine Fließkomma-Arithmetik auf Euro-Beträgen.
 */
export type Cents = number;

const formatters = new Map<string, Intl.NumberFormat>();

export function formatCents(cents: Cents, currency = "EUR", opts: { sign?: boolean; compact?: boolean } = {}) {
  const key = `${currency}-${opts.sign ? 1 : 0}-${opts.compact ? 1 : 0}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency,
      signDisplay: opts.sign ? "exceptZero" : "auto",
      notation: opts.compact ? "compact" : "standard",
      maximumFractionDigits: opts.compact ? 1 : 2,
    });
    formatters.set(key, f);
  }
  // Kein „−0,00 €“
  return f.format(cents === 0 ? 0 : cents / 100);
}

/**
 * Parst deutsche und internationale Eingaben exakt in Cent:
 * "87,43" · "87.43" · "1.234,56" · "1,234.56" · "12" · "12 €" · "-5,5"
 * Gibt null zurück, wenn die Eingabe nicht eindeutig ist.
 */
export function parseMoney(input: string): Cents | null {
  let s = input.trim().replace(/\s|€|eur/gi, "");
  if (!s) return null;
  let negative = false;
  if (s.startsWith("-") || s.startsWith("−")) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^\d[\d.,]*$/.test(s)) return null;
  const hasComma = s.includes(",");
  const hasDot = s.includes(".");
  let intPart = s;
  let fracPart = "";
  const splitAt = (idx: number) => {
    intPart = s.slice(0, idx);
    fracPart = s.slice(idx + 1);
  };
  if (hasComma && hasDot) {
    splitAt(Math.max(s.lastIndexOf(","), s.lastIndexOf(".")));
  } else if (hasComma || hasDot) {
    const sep = hasComma ? "," : ".";
    const parts = s.split(sep);
    const last = parts[parts.length - 1];
    if (parts.length === 2 && last.length >= 1 && last.length <= 2) {
      splitAt(s.lastIndexOf(sep));
    } else if (!parts.slice(1).every((p) => p.length === 3)) {
      return null; // z. B. "12,3456" ist nicht eindeutig
    }
  }
  // Tausendertrenner müssen in 3er-Gruppen stehen
  const groups = intPart.split(/[.,]/);
  if (groups.length > 1 && !groups.slice(1).every((g) => g.length === 3)) return null;
  intPart = groups.join("");
  if (!/^\d+$/.test(intPart) || !/^\d{0,2}$/.test(fracPart)) return null;
  const cents = Number(intPart) * 100 + Number((fracPart + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

export function sumCents(values: Cents[]): Cents {
  return values.reduce((a, b) => a + b, 0);
}

/** Teilt einen Betrag nach Gewichten exakt auf (Largest-Remainder, Summe bleibt gleich). */
export function allocate(total: Cents, weights: number[]): Cents[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const even = weights.map(() => 1);
    return allocate(total, even);
  }
  const raw = weights.map((w) => (total * w) / sum);
  const floored = raw.map((r) => Math.floor(r));
  let rest = total - floored.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - Math.floor(r) }))
    .sort((x, y) => y.frac - x.frac || x.i - y.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    floored[i] += 1;
    rest -= 1;
  }
  return floored;
}

/** Cent-Betrag als Eingabewert im deutschen Format ohne Währungszeichen (z. B. "1.234,50"). */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return "";
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
