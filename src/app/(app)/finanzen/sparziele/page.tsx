import { Target } from "lucide-react";
import { PrivateBadge } from "@/components/ui/private-badge";
import { getAppContext } from "@/lib/server/context";
import { loadFinanceMerged } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { diffDays, formatDate } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { Ring } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { SavingsActions, SavingsDialog } from "@/components/finance/forms";

export const metadata = { title: "Sparziele" };

export default async function SavingsPage() {
  const ctx = await getAppContext();
  // Gemeinsame Einträge + eigene private (🔒); jeder Eintrag ist in seinem Bereich berechnet
  const f = await loadFinanceMerged(ctx);
  const fam = ctx.scope === "family";
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><SavingsDialog scope={ctx.scope} /></div>
      {!f.savings.length ? (
        <Card><EmptyState icon={Target} title="Noch keine Sparziele" text="Urlaub, Notgroschen, neues Auto – Geld zurücklegen und Fortschritt sehen." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {f.savings.map((g) => {
            const have = g.saved_cents + g.reserved_cents;
            const pct = g.target_cents ? (have / g.target_cents) * 100 : 0;
            const rest = Math.max(0, g.target_cents - have);
            const months = g.target_date ? Math.max(1, Math.ceil(diffDays(f.today, g.target_date) / 30.44)) : null;
            return (
              <Card key={g.id} className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-4">
                    <Ring value={pct} tone={pct >= 100 ? "success" : "primary"}>{Math.min(999, Math.round(pct))} %</Ring>
                    <div>
                      <p className="flex items-center gap-1.5 font-medium">{fam && !g.household_id && <PrivateBadge />}{g.name}</p>
                      <p className="text-[12px] text-muted num">{formatCents(have)} von {formatCents(g.target_cents)}</p>
                    </div>
                  </div>
                  <SavingsActions g={g} scope={ctx.scope} />
                </div>
                <div className="mt-4 space-y-1 text-[12px] text-muted num">
                  {g.reserved_cents > 0 && <p>{formatCents(g.reserved_cents)} zurückgelegt (vom freien Geld abgezogen)</p>}
                  {rest > 0 && g.target_date && months && <p>Bis {formatDate(g.target_date)}: ≈ {formatCents(Math.ceil(rest / months))} pro Monat</p>}
                  {rest === 0 && <p className="text-success">Ziel erreicht 🎉</p>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
