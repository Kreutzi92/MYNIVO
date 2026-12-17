import { getAppContext } from "@/lib/server/context";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { SubNav } from "@/components/shell/sub-nav";

export default async function MealsLayout({ children }: LayoutProps<"/essen">) {
  const ctx = await getAppContext();
  return (
    <div>
      <PageHeader title="Essensplanung" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <SubNav label="Essensplanung" exact tabs={[{ href: "/essen", label: "Wochenplan" }, { href: "/essen/rezepte", label: "Rezepte" }]} />
      {children}
    </div>
  );
}
