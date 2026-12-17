"use client";
import { SubNav } from "@/components/shell/sub-nav";

const TABS = [
  { href: "/finanzen", label: "Überblick" },
  { href: "/finanzen/buchungen", label: "Buchungen" },
  { href: "/finanzen/konten", label: "Konten" },
  { href: "/finanzen/fixkosten", label: "Fixkosten" },
  { href: "/finanzen/budgets", label: "Budgets" },
  { href: "/finanzen/erwartet", label: "Erwartet" },
  { href: "/finanzen/prognose", label: "Prognose" },
  { href: "/finanzen/schulden", label: "Schulden" },
  { href: "/finanzen/sparziele", label: "Sparziele" },
];

export function FinanceTabs({ family }: { family: boolean }) {
  return <SubNav label="Finanzen" tabs={family ? [...TABS, { href: "/finanzen/aufteilung", label: "Aufteilung" }] : TABS} />;
}
