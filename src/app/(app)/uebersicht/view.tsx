"use client";
import { useDashboardData, useDashboardLayout } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { renderWidget } from "@/components/dashboard/widgets";
import { DashboardGrid } from "@/components/dashboard/grid";
import { DashboardHero, heroTypes } from "@/components/dashboard/hero";
import { StartTogether } from "@/components/dashboard/start-together";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { LoadError } from "@/components/shell/load-error";
import { DEFAULT_WIDGETS, widgetDef } from "@/lib/widgets";

/** Übersicht – Layout und Widget-Daten aus dem lokalen Bestand, Aktualisierung im Hintergrund. */
export function DashboardView() {
  const p = useDataParams();
  const scope = p.scope === "family" && p.householdId ? "family" : "me";
  const layout = useDashboardLayout();
  let widgets = layout.data?.widgets ?? [];
  if (layout.data && !layout.data.layoutId) {
    // Haushalt: gemeinsame Grundkonfiguration, sonst Standard
    const defaults = (scope === "family" && layout.data.householdDefaults) || DEFAULT_WIDGETS[scope];
    widgets = defaults.map((t, i) => ({ widget_type: t, position: i, size: widgetDef(t)?.defaultSize ?? "md", hidden: false }))
      .filter((w) => widgetDef(w.widget_type) && p.enabledModules.includes(widgetDef(w.widget_type)!.module));
  }
  const visible = widgets.filter((w) => !w.hidden).map((w) => w.widget_type);
  // Kopfbereich (Kennzahlen, „Euer Tag“) braucht ein paar Daten zusätzlich zu den sichtbaren Widgets
  const types = layout.data ? [...new Set([...visible, ...heroTypes(p)])].sort() : [];
  const { data, isError } = useDashboardData(types);

  const header = <DashboardHero scope={scope} data={data} />;
  if (layout.isError || isError) return <div>{header}<LoadError /></div>;
  if (!layout.data || (types.length > 0 && !data)) return <div>{header}<PageSkeleton header={false} /></div>;

  const nodes = Object.fromEntries(visible.map((t) => [t, data ? renderWidget(t, { data, scope, userId: p.userId }) : null]));
  return (
    <div>
      {header}
      {scope === "family" && <StartTogether />}
      <DashboardGrid
        key={`${scope}-${p.householdId}`}
        initial={widgets.map(({ widget_type, size, hidden }) => ({ widget_type, size, hidden }))}
        nodes={nodes}
        scope={scope}
        enabledModules={p.enabledModules}
        canSetDefault={scope === "family" && p.level >= 4}
      />
    </div>
  );
}
