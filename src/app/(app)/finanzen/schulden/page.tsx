import { Landmark } from "lucide-react";
import { PrivateBadge } from "@/components/ui/private-badge";
import { getAppContext } from "@/lib/server/context";
import { loadFinance, loadFinanceMerged } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { DebtActions, DebtDialog, type DebtRow } from "@/components/finance/forms";

export const metadata = { title: "Schulden" };

export default async function DebtsPage() {
  const ctx = await getAppContext();
  // Listen inkl. eigener privater Einträge (🔒), Summen nur gemeinsam (Variante A)
  const [f, shared] = await Promise.all([loadFinanceMerged(ctx), loadFinance(ctx)]);
  const fam = ctx.scope === "family";
  const privIds = new Set(f.privateAccountIds);
  const accounts = f.accounts.map((a) => ({ id: a.account_id!, name: `${privIds.has(a.account_id!) ? "🔒 " : ""}${a.name!}` }));
  const total = shared.debts.reduce((s, d) => s + d.projection.remaining_cents, 0);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted num">Restschuld gesamt: <strong className="text-fg">{formatCents(total)}</strong></p>
        <DebtDialog today={f.today} />
      </div>
      {!f.debts.length ? (
        <Card><EmptyState icon={Landmark} title="Keine offenen Schulden" text="Kredite, Ratenkäufe oder private Darlehen mit Tilgungsplan erfassen." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {f.debts.map((d) => {
            const p = d.projection;
            const paidPct = d.original_cents ? (p.paid_principal_cents / d.original_cents) * 100 : 0;
            return (
              <Card key={d.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">{fam && !d.household_id && <PrivateBadge />}{d.creditor}</p>
                    <p className="text-[12px] text-muted num">{Number(d.interest_rate).toLocaleString("de-DE")} % p. a. · Rate {formatCents(d.monthly_rate_cents)}</p>
                  </div>
                  <DebtActions d={{ ...d, interest_rate: Number(d.interest_rate) } as DebtRow} accounts={accounts} today={f.today} />
                </div>
                <p className="mt-4 text-[22px] font-semibold num">{formatCents(p.remaining_cents)}</p>
                <Progress className="mt-2" value={paidPct} tone="success" label={`${Math.round(paidPct)} % getilgt`} />
                <dl className="mt-3 grid grid-cols-2 gap-2 text-[12px]">
                  <div><dt className="text-muted">Getilgt</dt><dd className="num">{formatCents(p.paid_principal_cents)} von {formatCents(d.original_cents)}</dd></div>
                  <div><dt className="text-muted">Schuldenfrei</dt><dd className="num">{p.payoff_date ? `${formatDate(p.payoff_date)} (${p.months_to_payoff} Mon.)` : p.remaining_cents === 0 ? "erreicht" : <span className="text-danger">Rate deckt die Zinsen nicht</span>}</dd></div>
                  {p.total_interest_cents > 0 && <div><dt className="text-muted">Zinsen bis Ende (geschätzt)</dt><dd className="num">{formatCents(p.total_interest_cents)}</dd></div>}
                  {d.next_due_date && <div><dt className="text-muted">Nächste Rate</dt><dd>{formatDate(d.next_due_date)}</dd></div>}
                </dl>
                {d.payments.length > 0 && (
                  <details className="mt-3 text-[12px]">
                    <summary className="cursor-pointer text-muted">{d.payments.length} Zahlungen</summary>
                    <ul className="mt-2 space-y-1">
                      {[...d.payments].sort((a, b) => b.paid_on.localeCompare(a.paid_on)).slice(0, 12).map((pm, i) => (
                        <li key={i} className="flex justify-between num"><span>{formatDate(pm.paid_on)}{pm.is_special && " · Sondertilgung"}</span><span>{formatCents(pm.principal_cents)}{pm.interest_cents > 0 && ` + ${formatCents(pm.interest_cents)} Zins`}</span></li>
                      ))}
                    </ul>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
