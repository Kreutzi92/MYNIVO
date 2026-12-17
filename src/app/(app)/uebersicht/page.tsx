import { getAppContext } from "@/lib/server/context";
import { loadDashboardData, loadLayout } from "@/lib/server/dashboard";
import { loadFinance } from "@/lib/server/finance";
import { renderWidget } from "@/components/dashboard/widgets";
import { DashboardGrid } from "@/components/dashboard/grid";
import { Greeting } from "@/components/dashboard/greeting";
import { ScopeBadge } from "@/components/shell/page-header";
import { DEFAULT_WIDGETS, widgetDef } from "@/lib/widgets";

export const metadata = { title: "Übersicht" };

export default async function DashboardPage() {
  const ctx = await getAppContext();
  // Finanzdaten schon starten, während das Layout lädt (React cache teilt das Ergebnis)
  if (ctx.settings.enabled_modules.includes("finance")) void loadFinance(ctx);
  const { widgets: stored, layoutId, householdDefaults } = await loadLayout(ctx);
  const scope = ctx.scope;
  let widgets = stored;
  if (!layoutId) {
    // Haushalt: gemeinsame Grundkonfiguration, sonst Standard
    const defaults = (scope === "family" && householdDefaults) || DEFAULT_WIDGETS[scope];
    widgets = defaults.map((t, i) => ({ widget_type: t, position: i, size: widgetDef(t)?.defaultSize ?? "md", hidden: false }))
      .filter((w) => widgetDef(w.widget_type) && ctx.settings.enabled_modules.includes(widgetDef(w.widget_type)!.module));
  }
  const visible = widgets.filter((w) => !w.hidden).map((w) => w.widget_type);
  const data = await loadDashboardData(ctx, visible);
  const nodes = Object.fromEntries(visible.map((t) => [t, renderWidget(t, { data, scope, userId: ctx.user.id })]));

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <Greeting name={ctx.profile.first_name} timeZone={ctx.settings.timezone} />
        <ScopeBadge scope={scope} householdName={ctx.household?.household.name} />
      </div>
      <DashboardGrid
        key={`${scope}-${ctx.householdId}`}
        initial={widgets.map(({ widget_type, size, hidden }) => ({ widget_type, size, hidden }))}
        nodes={nodes}
        scope={scope}
        enabledModules={ctx.settings.enabled_modules}
        canSetDefault={scope === "family" && ctx.level >= 4}
      />
    </div>
  );
}
