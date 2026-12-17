import {
  LayoutGrid, Users, Wallet, ShoppingCart, CalendarDays, CheckSquare, HeartPulse, Target, Repeat,
  Car, FileText, UtensilsCrossed, StickyNote, Sparkles, Settings, type LucideIcon,
} from "lucide-react";

export type ModuleKey =
  | "dashboard" | "family" | "finance" | "shopping" | "calendar" | "tasks" | "health" | "goals"
  | "habits" | "vehicles" | "documents" | "meals" | "notes" | "ai" | "settings";

export interface NavItem { key: ModuleKey; label: string; href: string; icon: LucideIcon; optional: boolean }

export const NAV: NavItem[] = [
  { key: "dashboard", label: "Übersicht", href: "/uebersicht", icon: LayoutGrid, optional: false },
  { key: "family", label: "Familie", href: "/familie", icon: Users, optional: true },
  { key: "finance", label: "Finanzen", href: "/finanzen", icon: Wallet, optional: true },
  { key: "shopping", label: "Einkaufen", href: "/einkaufen", icon: ShoppingCart, optional: true },
  { key: "calendar", label: "Kalender", href: "/kalender", icon: CalendarDays, optional: true },
  { key: "tasks", label: "Aufgaben", href: "/aufgaben", icon: CheckSquare, optional: true },
  { key: "health", label: "Gesundheit", href: "/gesundheit", icon: HeartPulse, optional: true },
  { key: "goals", label: "Ziele", href: "/ziele", icon: Target, optional: true },
  { key: "habits", label: "Gewohnheiten", href: "/gewohnheiten", icon: Repeat, optional: true },
  { key: "vehicles", label: "Fahrzeuge", href: "/fahrzeuge", icon: Car, optional: true },
  { key: "documents", label: "Dokumente", href: "/dokumente", icon: FileText, optional: true },
  { key: "meals", label: "Essensplanung", href: "/essen", icon: UtensilsCrossed, optional: true },
  { key: "notes", label: "Notizen", href: "/notizen", icon: StickyNote, optional: true },
  { key: "ai", label: "MYNIVO AI", href: "/ai", icon: Sparkles, optional: true },
  { key: "settings", label: "Einstellungen", href: "/einstellungen", icon: Settings, optional: false },
];

export const MODULE_LABELS: Record<string, string> = Object.fromEntries(NAV.filter((n) => n.optional).map((n) => [n.key, n.label]));

export function visibleNav(enabled: string[], order: string[]) {
  const items = NAV.filter((n) => !n.optional || enabled.includes(n.key));
  if (!order.length) return items;
  const idx = (k: string) => {
    const i = order.indexOf(k);
    return i === -1 ? 999 : i;
  };
  const fixedFirst = items.filter((i) => i.key === "dashboard");
  const fixedLast = items.filter((i) => i.key === "settings");
  const middle = items.filter((i) => i.key !== "dashboard" && i.key !== "settings").sort((a, b) => idx(a.key) - idx(b.key));
  return [...fixedFirst, ...middle, ...fixedLast];
}
