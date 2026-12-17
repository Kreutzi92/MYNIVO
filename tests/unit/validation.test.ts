import { describe, expect, it } from "vitest";
import { parseDecimal } from "@/lib/validation";

describe("parseDecimal", () => {
  it.each([
    ["72,5", 72.5], ["72.5", 72.5], ["1.500", 1500], ["1.234,56", 1234.56], ["1,234.5", 1234.5],
    ["-3,2", -3.2], ["8000", 8000], ["0,25", 0.25], ["1.5", 1.5], ["12.345.678", 12345678], [" 7 ", 7],
  ])("%s → %d", (raw, n) => expect(parseDecimal(raw)).toBe(n));
  it("ungültig", () => {
    expect(parseDecimal("")).toBeNaN();
    expect(parseDecimal("abc")).toBeNaN();
  });
});

import { guessDocCategory, titleFromFilename, formatBytes } from "@/lib/documents";
describe("Dokumente", () => {
  it("Titel und Kategorie aus Dateinamen", () => {
    expect(titleFromFilename("rechnung_strom-2026.pdf")).toBe("Rechnung strom 2026");
    expect(guessDocCategory("Rechnung_Strom.pdf")).toBe("invoices");
    expect(guessDocCategory("Kfz-Versicherung Police.pdf")).toBe("insurance");
    expect(guessDocCategory("scan001.jpg")).toBe("other");
  });
  it("Dateigröße", () => {
    expect(formatBytes(2_621_440)).toBe("2,5 MB");
    expect(formatBytes(800)).toBe("800 B");
  });
});
