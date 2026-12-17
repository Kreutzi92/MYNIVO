import { getAppContext } from "@/lib/server/context";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { SubNav } from "@/components/shell/sub-nav";

export default async function ShoppingLayout({ children }: LayoutProps<"/einkaufen">) {
  const ctx = await getAppContext();
  return (
    <div>
      <PageHeader title="Einkaufen" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <SubNav label="Einkaufen" exact={false} tabs={[
        { href: "/einkaufen", label: "Listen" },
        { href: "/einkaufen/vorrat", label: "Vorrat" },
        { href: "/einkaufen/verlauf", label: "Verlauf & Preise" },
      ]} />
      {children}
    </div>
  );
}
