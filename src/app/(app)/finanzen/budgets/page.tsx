import { PiggyBank, AlertTriangle, AlertOctagon } from "lucide-react";
import { PrivateBadge } from "@/components/ui/private-badge";
import { getAppContext } from "@/lib/server/context";
import { loadFinanceMerged } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { BudgetActions, BudgetDialog, type BudgetRow } from "@/components/finance/forms";

export const metadata = { title: "Budgets" };

const LEVEL = {
  ok: { tone: "primary" as const, text: null, icon: null },
  warn75: { tone: "warning" as const, text: "75 % erreicht", icon: AlertTriangle },
  warn90: { tone: "warning" as const, text: "90 % erreicht", icon: AlertTriangle },
  over: { tone: "danger" as const, text: "Überschritten", icon: AlertOctagon },
};

export default async function BudgetsPage() {
  const ctx = await getAppContext();
  // Gemeinsame Einträge + eigene private (🔒); jeder Eintrag ist in seinem Bereich berechnet
  const f = await loadFinanceMerged(ctx);
  const fam = ctx.scope === "family";
  const catName = new Map(f.categories.map((c) => [c.id, c.name]));
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><BudgetDialog categories={f.categories} scope={ctx.scope} /></div>
      {!f.budgets.length ? (
        <Card><EmptyState icon={PiggyBank} title="Noch keine Budgets" text="Lege Grenzen für Kategorien fest – MYNIVO warnt bei 75 %, 90 % und 100 %." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {f.budgets.map((b) => {
            const pct = b.amount_cents ? (b.spent_cents / b.amount_cents) * 100 : 0;
            const l = LEVEL[b.level];
            const rest = b.amount_cents - b.spent_cents;
            return (
              <Card key={b.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="flex items-center gap-1.5 font-medium">{fam && !b.household_id && <PrivateBadge />}{b.name}</p>
                    <p className="text-[12px] text-muted">{b.category_id ? catName.get(b.category_id) : "Alle Ausgaben"} · {formatDate(b.range.start)} – {formatDate(b.range.end)}</p>
                  </div>
                  <BudgetActions b={b as BudgetRow} categories={f.categories} scope={ctx.scope} />
                </div>
                <div className="mt-4 flex items-baseline justify-between num">
                  <span className="text-[22px] font-semibold">{formatCents(b.spent_cents)}</span>
                  <span className="text-[13px] text-muted">von {formatCents(b.amount_cents)}</span>
                </div>
                <Progress className="mt-2" value={pct} tone={l.tone} label={`${b.name}: ${Math.round(pct)} % verbraucht`} />
                <div className="mt-2 flex items-center justify-between text-[12px]">
                  {l.icon ? <span className={`inline-flex items-center gap-1 font-medium ${b.level === "over" ? "text-danger" : "text-warning"}`}><l.icon className="size-3.5" /> {l.text}</span> : <span className="text-muted num">{Math.round(pct)} % verbraucht</span>}
                  <span className="text-muted num">{rest >= 0 ? `${formatCents(rest)} übrig · ${formatCents(b.daily_cents)}/Tag` : `${formatCents(-rest)} drüber`}</span>
                </div>
                {b.reserve_in_free_money && <p className="mt-2 text-[11px] text-muted">Restbudget wird vom freien Geld zurückgehalten.</p>}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
