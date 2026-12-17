import { describe, expect, it } from "vitest";
import { estimateTotal, guessCategory, parseItem } from "@/lib/shopping";

describe("Schnelleingabe", () => {
  it.each([
    ["2 kg Äpfel", { name: "Äpfel", quantity: 2, unit: "kg" }],
    ["Äpfel 2kg", { name: "Äpfel", quantity: 2, unit: "kg" }],
    ["3x Milch", { name: "Milch", quantity: 3, unit: null }],
    ["Milch x3", { name: "Milch", quantity: 3, unit: null }],
    ["500g Hackfleisch", { name: "Hackfleisch", quantity: 500, unit: "g" }],
    ["1,5 l Apfelsaft", { name: "Apfelsaft", quantity: 1.5, unit: "l" }],
    ["brot", { name: "Brot", quantity: 1, unit: null }],
    ["2 Packungen Nudeln", { name: "Nudeln", quantity: 2, unit: "Pck." }],
    ["7up", { name: "7up", quantity: 1, unit: null }],
  ])("%s", (input, expected) => {
    expect(parseItem(input)).toEqual(expected);
  });
  it("leer → null", () => expect(parseItem("   ")).toBeNull());
});

describe("Abteilungen", () => {
  it.each([
    ["Äpfel", "obst_gemuese"], ["Vollmilch", "kuehlregal"], ["Eier", "kuehlregal"], ["Hackfleisch", "fleisch_fisch"],
    ["Toilettenpapier", "drogerie"], ["Spülmittel", "haushalt"], ["Mineralwasser", "getraenke"], ["Spaghetti", "vorrat"],
    ["Eisbergsalat", "obst_gemuese"], ["Glühwein", "getraenke"], ["Irgendwas", "sonstiges"],
  ])("%s → %s", (name, cat) => expect(guessCategory(name)).toBe(cat));
});

describe("Summen", () => {
  it("nimmt tatsächliche vor geschätzten Preisen", () => {
    expect(estimateTotal([
      { checked: true, est_price_cents: 100, actual_price_cents: 120 },
      { checked: false, est_price_cents: 200, actual_price_cents: null },
    ], true)).toBe(120);
  });
});
