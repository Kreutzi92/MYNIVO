import { getAppContext } from "@/lib/server/context";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { SubNav } from "@/components/shell/sub-nav";

export default async function TasksLayout({ children }: LayoutProps<"/aufgaben">) {
  const ctx = await getAppContext();
  return (
    <div>
      <PageHeader title="Aufgaben" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      {ctx.scope === "family" && ctx.householdId && (
        <SubNav label="Aufgaben" tabs={[{ href: "/aufgaben", label: "Aufgaben" }, { href: "/aufgaben/haushaltsplan", label: "Haushaltsplan" }]} />
      )}
      {children}
    </div>
  );
}
