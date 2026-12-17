export type WidgetSize = "sm" | "md" | "lg" | "xl";
export type WidgetScope = "me" | "family";

export interface WidgetDef {
  type: string;
  label: string;
  group: "Finanzen" | "Gesundheit" | "Organisation" | "Familie";
  scopes: WidgetScope[];
  module: string;
  defaultSize: WidgetSize;
}

export const WIDGETS: WidgetDef[] = [
  { type: "finance.free", label: "Frei verfügbar", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "md" },
  { type: "finance.balance", label: "Kontostand", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "sm" },
  { type: "finance.month", label: "Einnahmen & Ausgaben", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "md" },
  { type: "finance.upcoming", label: "Nächste Abbuchungen", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "md" },
  { type: "finance.expected", label: "Erwartete Einnahmen", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "sm" },
  { type: "finance.daily", label: "Tagesbudget", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "sm" },
  { type: "finance.savings_rate", label: "Sparquote", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "sm" },
  { type: "finance.debt", label: "Schuldenfortschritt", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "sm" },
  { type: "finance.budgets", label: "Budgets", group: "Finanzen", scopes: ["me", "family"], module: "finance", defaultSize: "md" },
  { type: "health.checkin", label: "Täglicher Check-in", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "md" },
  { type: "health.weight", label: "Körpergewicht", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "sm" },
  { type: "health.vitals", label: "Puls & Blutdruck", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "sm" },
  { type: "health.sleep", label: "Schlaf", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "sm" },
  { type: "health.steps", label: "Schritte", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "sm" },
  { type: "health.water", label: "Trinkmenge", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "sm" },
  { type: "health.mood", label: "Stimmung & Energie", group: "Gesundheit", scopes: ["me"], module: "health", defaultSize: "md" },
  { type: "org.today", label: "Heutige Termine", group: "Organisation", scopes: ["me", "family"], module: "calendar", defaultSize: "md" },
  { type: "org.week", label: "Nächste 7 Tage", group: "Organisation", scopes: ["me", "family"], module: "calendar", defaultSize: "md" },
  { type: "org.tasks", label: "Offene Aufgaben", group: "Organisation", scopes: ["me", "family"], module: "tasks", defaultSize: "md" },
  { type: "org.overdue", label: "Überfällige Aufgaben", group: "Organisation", scopes: ["me", "family"], module: "tasks", defaultSize: "sm" },
  { type: "org.shopping", label: "Einkaufsliste", group: "Organisation", scopes: ["me", "family"], module: "shopping", defaultSize: "md" },
  { type: "org.birthdays", label: "Geburtstage", group: "Organisation", scopes: ["me", "family"], module: "calendar", defaultSize: "sm" },
  { type: "family.budget", label: "Haushaltsbudget", group: "Familie", scopes: ["family"], module: "finance", defaultSize: "md" },
  { type: "family.chores", label: "Gemeinsame Aufgaben", group: "Familie", scopes: ["family"], module: "tasks", defaultSize: "md" },
  { type: "family.meals", label: "Essensplan", group: "Familie", scopes: ["me", "family"], module: "meals", defaultSize: "md" },
  { type: "family.savings", label: "Sparziele", group: "Familie", scopes: ["me", "family"], module: "finance", defaultSize: "md" },
  { type: "family.kids", label: "Kindertermine", group: "Familie", scopes: ["family"], module: "family", defaultSize: "md" },
];

export const DEFAULT_WIDGETS: Record<WidgetScope, string[]> = {
  me: ["finance.free", "health.checkin", "org.today", "org.tasks", "finance.upcoming", "finance.month", "org.shopping", "health.weight"],
  family: ["family.budget", "org.shopping", "org.week", "family.chores", "family.meals", "family.savings", "finance.upcoming"],
};

export const widgetDef = (type: string) => WIDGETS.find((w) => w.type === type);

/** Im gemeinsamen Bereich sind alle Widgets erlaubt (private wie Gesundheit zeigen nur die eigenen Daten). */
export const widgetAllowed = (d: WidgetDef | undefined, scope: WidgetScope) => !!d && (scope === "family" || d.scopes.includes(scope));
