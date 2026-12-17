import { HandCoins } from "lucide-react";
import { PrivateBadge } from "@/components/ui/private-badge";
import { getAppContext } from "@/lib/server/context";
import { loadFinance, loadFinanceMerged, expectedTotals } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { ExpectedActions, ExpectedDialog, type ExpectedRow } from "@/components/finance/forms";
import { EI_STATUS_LABEL, EI_TYPE_LABEL } from "@/lib/labels";

export const metadata = { title: "Erwartete Einnahmen" };

const TONE: Record<string, "neutral" | "info" | "primary" | "success" | "warning" | "danger"> = {
  planned: "neutral", applied: "info", processing: "info", confirmed: "primary", partially_received: "warning", received: "success", rejected: "danger", overdue: "danger",
};

export default async function ExpectedPage() {
  const ctx = await getAppContext();
  // Listen inkl. eigener privater Einträge (🔒), Summen nur gemeinsam (Variante A)
  const [f, shared] = await Promise.all([loadFinanceMerged(ctx), loadFinance(ctx)]);
  const fam = ctx.scope === "family";
  const t = expectedTotals(shared.expected, f.today);
  const privIds = new Set(f.privateAccountIds);
  const accounts = f.accounts.map((a) => ({ id: a.account_id!, name: `${privIds.has(a.account_id!) ? "🔒 " : ""}${a.name!}` }));
  const rows = f.expected as unknown as ExpectedRow[];
  const open = rows.filter((e) => !["received", "rejected"].includes(e.status));
  const closed = rows.filter((e) => ["received", "rejected"].includes(e.status));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted num">Noch offen: <strong className="text-fg">{formatCents(t.open_cents)}</strong> – zählt <strong className="text-fg">nicht</strong> zum verfügbaren Geld, bis es eingegangen ist.</p>
        <ExpectedDialog today={f.today} />
      </div>
      {!rows.length && <Card><EmptyState icon={HandCoins} title="Keine erwarteten Einnahmen" text="Steuererstattung, Kindergeld, offene Forderungen – hier behältst du sie im Blick." /></Card>}
      {[{ title: "Offen", list: open }, { title: "Abgeschlossen", list: closed }].map(({ title, list }) => list.length > 0 && (
        <section key={title}>
          <h2 className="mb-2 text-[13px] font-medium text-muted">{title}</h2>
          <Card><CardContent className="divide-y divide-line p-0">
            {list.map((e) => {
              const overdue = !["received", "rejected"].includes(e.status) && e.expected_on < f.today;
              return (
                <div key={e.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium">{fam && !(e as { household_id?: string | null }).household_id && <PrivateBadge />}{e.title} <Badge tone={overdue ? "danger" : TONE[e.status]}>{overdue && e.status !== "overdue" ? "Überfällig" : EI_STATUS_LABEL[e.status]}</Badge></p>
                    <p className="text-[12px] text-muted">{EI_TYPE_LABEL[e.income_type]} · erwartet {formatDate(e.expected_on)}</p>
                    {e.received_cents > 0 && e.status !== "received" && <Progress className="mt-2 max-w-xs" value={(e.received_cents / e.amount_cents) * 100} tone="success" label="Bereits eingegangen" />}
                  </div>
                  <div className="text-right num">
                    <p className="font-medium">{formatCents(e.amount_cents)}</p>
                    {e.received_cents > 0 && <p className="text-[11px] text-success">{formatCents(e.received_cents)} erhalten</p>}
                  </div>
                  <ExpectedActions e={e} accounts={accounts} today={f.today} />
                </div>
              );
            })}
          </CardContent></Card>
        </section>
      ))}
    </div>
  );
}
