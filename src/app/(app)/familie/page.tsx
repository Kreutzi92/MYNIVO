import Link from "next/link";
import { Users } from "lucide-react";
import { getAppContext, ROLE_LABEL, scopeFilter } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { FamilyView } from "./client";

export const metadata = { title: "Familie" };

export default async function FamilyPage() {
  const ctx = await getAppContext();
  const today = todayIn(ctx.settings.timezone);
  if (!ctx.householdId) {
    return (
      <div>
        <PageHeader title="Familie" />
        <Card><EmptyState icon={Users} title="Noch kein Haushalt" text="Gründe einen Haushalt oder tritt mit einem Einladungscode bei – dann plant ihr Kinder, Reisen und Alltag gemeinsam."
          action={<Button asChild><Link href="/einstellungen/haushalt">Haushalt einrichten</Link></Button>} /></Card>
      </div>
    );
  }
  const sb = ctx.supabase;
  const [members, { data: children }, { data: trips }, { data: ledger }] = await Promise.all([
    sb.rpc("household_directory", { p_household: ctx.householdId }).then((r) => r.data ?? []),
    sb.from("children").select("id, first_name, birthday, color, institution_type, institution_name, class_name, allowance_cents, allowance_interval").eq("household_id", ctx.householdId).order("birthday", { ascending: true, nullsFirst: false }),
    scopeFilter(sb.from("trips").select("id, title, destination, starts_on, ends_on, budget_cents, notes"), ctx).gte("ends_on", today).order("starts_on"),
    sb.from("child_ledger").select("child_id, amount_cents, points"),
  ]);
  return (
    <div>
      <PageHeader title="Familie" subtitle={<ScopeBadge scope="family" householdName={ctx.household?.household.name} />} />
      <FamilyView
        today={today}
        scope={ctx.scope}
        canManage={ctx.level >= 3}
        members={members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color, role: ROLE_LABEL[m.role], me: m.user_id === ctx.user.id }))}
        childList={(children ?? []).map((c) => {
          const rows = (ledger ?? []).filter((l) => l.child_id === c.id);
          return { ...c, balance_cents: rows.reduce((s, l) => s + Number(l.amount_cents), 0), points: rows.reduce((s, l) => s + l.points, 0) };
        })}
        trips={trips ?? []}
      />
    </div>
  );
}
