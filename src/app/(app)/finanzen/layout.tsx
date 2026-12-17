import { getAppContext } from "@/lib/server/context";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { FinanceTabs } from "@/components/finance/finance-tabs";

export default async function FinanceLayout({ children }: LayoutProps<"/finanzen">) {
  const ctx = await getAppContext();
  return (
    <div>
      <PageHeader title="Finanzen" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      {ctx.scope === "family" && ctx.level < 3 ? (
        <p className="rounded-2xl bg-field p-6 text-[14px] text-muted">Die Haushaltsfinanzen sind für deine Rolle nicht freigegeben.</p>
      ) : (
        <>
          <FinanceTabs family={ctx.scope === "family"} />
          {children}
        </>
      )}
    </div>
  );
}
