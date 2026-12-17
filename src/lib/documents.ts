export const DOC_CATEGORIES = ["contracts", "invoices", "insurance", "authorities", "taxes", "work", "health", "vehicles", "children", "warranties", "other"] as const;
export type DocCategory = (typeof DOC_CATEGORIES)[number];
export const DOC_CATEGORY_LABEL: Record<DocCategory, string> = {
  contracts: "Verträge", invoices: "Rechnungen", insurance: "Versicherungen", authorities: "Behörden", taxes: "Steuern", work: "Arbeit",
  health: "Gesundheit", vehicles: "Fahrzeuge", children: "Kinder", warranties: "Garantien", other: "Sonstiges",
};
export const DOC_MIME = ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/heic"] as const;
export const DOC_MAX_BYTES = 25 * 1024 * 1024;
export const DOC_EXT: Record<string, string> = { "application/pdf": "pdf", "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/heic": "heic" };

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toLocaleString("de-DE", { maximumFractionDigits: 0 })} KB`;
  return `${(n / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}

/** Titelvorschlag aus dem Dateinamen: „rechnung_strom-2026.pdf“ → „Rechnung strom 2026“. */
export function titleFromFilename(name: string) {
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return base ? base[0].toUpperCase() + base.slice(1) : "Dokument";
}

/** Kategorie aus Dateinamen erraten (nur Vorschlag). */
export function guessDocCategory(name: string): DocCategory {
  const n = name.toLowerCase();
  const rules: [DocCategory, RegExp][] = [
    ["invoices", /rechnung|invoice|quittung|beleg/], ["contracts", /vertrag|contract|kündigung/], ["insurance", /versicherung|police|insurance/],
    ["taxes", /steuer|finanzamt|elster|lohnsteuer/], ["work", /gehalt|lohn|arbeits|zeugnis/], ["health", /arzt|befund|rezept|impf|kranken/],
    ["vehicles", /kfz|fahrzeug|zulassung|tüv|hu\b/], ["children", /kita|schule|zeugnis|kinder/], ["warranties", /garantie|gewährleistung|warranty/],
    ["authorities", /amt|behörde|ausweis|meldebescheinigung|bescheid/],
  ];
  return rules.find(([, r]) => r.test(n))?.[0] ?? "other";
}
