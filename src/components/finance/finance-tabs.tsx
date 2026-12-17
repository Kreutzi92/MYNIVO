"use client";
import { usePathname } from "next/navigation";
import { SubNav } from "@/components/shell/sub-nav";

/** Die Hauptbereiche – alles Weitere liegt als Kachel auf dem Überblick („Mehr in Finanzen“). */
const PRIMARY = [
  { href: "/finanzen", label: "Überblick" },
  { href: "/finanzen/buchungen", label: "Buchungen" },
  { href: "/finanzen/fixkosten", label: "Fixkosten & Abos" },
  { href: "/finanzen/konten", label: "Konten" },
  { href: "/finanzen/budgets", label: "Budgets" },
];

export const FINANCE_MORE = [
  { href: "/finanzen/erwartet", label: "Erwartet" },
  { href: "/finanzen/sparziele", label: "Sparziele" },
  { href: "/finanzen/schulden", label: "Schulden" },
  { href: "/finanzen/prognose", label: "Prognose" },
  { href: "/finanzen/aufteilung", label: "Aufteilung", familyOnly: true },
];

export function FinanceTabs() {
  const path = usePathname();
  // Auf einer Unterseite aus „Mehr“ erscheint sie als fünfter Tab – so bleibt klar, wo man ist.
  const current = FINANCE_MORE.find((m) => path === m.href || path.startsWith(m.href + "/"));
  return <SubNav label="Finanzen" tabs={current ? [...PRIMARY, current] : PRIMARY} />;
}
