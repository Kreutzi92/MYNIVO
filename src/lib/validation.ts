import { z } from "zod";
import { parseMoney } from "./money";

export const zMoney = z
  .string()
  .trim()
  .min(1, "Bitte gib einen Betrag ein.")
  .transform((v, ctx) => {
    const c = parseMoney(v);
    if (c === null) {
      ctx.addIssue({ code: "custom", message: "Ungültiger Betrag, z. B. 12,50" });
      return z.NEVER;
    }
    return c;
  });
export const zMoneyOptional = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    const c = parseMoney(v);
    if (c === null) {
      ctx.addIssue({ code: "custom", message: "Ungültiger Betrag" });
      return z.NEVER;
    }
    return c;
  });
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ungültiges Datum");
export const zDateOptional = z.string().optional().transform((v) => (v ? v : null)).pipe(zDate.nullable());
export const zUuid = z.string().uuid();
export const zText = (max: number, label = "Eingabe") =>
  z.string().trim().min(1, `${label} fehlt.`).max(max, `${label} ist zu lang.`);
export const zOptText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : null));
export const zBool = z.union([z.literal("on"), z.literal("true"), z.literal("1"), z.literal("false"), z.literal("")]).optional()
  .transform((v) => v === "on" || v === "true" || v === "1");
export const zPassword = z
  .string()
  .min(10, "Mindestens 10 Zeichen.")
  .max(128)
  .regex(/[A-Za-z]/, "Mindestens ein Buchstabe.")
  .regex(/\d/, "Mindestens eine Ziffer.");

/**
 * Deutsche und internationale Dezimalschreibweise:
 * "72,5" → 72.5 · "72.5" → 72.5 · "1.500" → 1500 · "1.234,56" → 1234.56 · "1,234.5" → 1234.5
 */
export function parseDecimal(raw: string): number {
  const s = raw.trim().replace(/\s/g, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    return lastComma > lastDot ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s.replace(/,/g, ""));
  }
  if (lastComma >= 0) return /^-?\d{1,3}(,\d{3})+$/.test(s) && s.split(",").length > 2 ? Number(s.replace(/,/g, "")) : Number(s.replace(",", "."));
  if (lastDot >= 0 && /^-?\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ""));
  return Number(s);
}

/** Pflicht-Dezimalzahl aus einem Formularfeld. */
export const zDecimal = (msg = "Bitte eine Zahl eingeben.") =>
  z.string().trim().min(1, msg).transform(parseDecimal).pipe(z.number({ message: "Bitte eine Zahl eingeben." }).finite("Bitte eine Zahl eingeben."));
/** Optionale Dezimalzahl (leer → null). */
export const zDecimalOptional = z.string().trim().optional()
  .transform((v) => (v ? parseDecimal(v) : null)).pipe(z.number({ message: "Bitte eine Zahl eingeben." }).finite("Bitte eine Zahl eingeben.").nullable());
