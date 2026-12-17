"use client";
import Link from "next/link";
import { Suspense } from "react";
import { AlertTriangle, Info, Wallet } from "lucide-react";
import { expectedTotals } from "@/lib/data/finance";
import { useFinance } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Amount } from "@/components/finance/amount";
import { TransactionLauncher } from "@/components/finance/transaction-dialog";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { LoadError } from "@/components/shell/load-error";
import { TxButtons, EditTxButton } from "./tx-buttons";

/** Finanz-Übersicht – rendert sofort aus dem lokalen Bestand, aktualisiert im Hintergrund. */
export function FinanceOverview() {
  const p = useDataParams();
  const { data: f, isError } = useFinance();
  if (!f) return isError ? <LoadError /> : <PageSkeleton header={false} />;
  const accounts = f.accounts.map((a) => ({ id: a.account_id!, name: a.name! }));
  const exp = expectedTotals(f.expected, f.today);
  const catName = new Map(f.categories.map((c) => [c.id, c.name]));

  return (
    <Suspense>
      <TransactionLauncher accounts={accounts} categories={f.categories} today={f.today}>
        {f.accounts.length === 0 ? (
          <Card><EmptyState icon={Wallet} title="Noch keine Konten in diesem Bereich" text={p.scope === "family" ? "Legt ein gemeinsames Konto an, z. B. eine Haushaltskasse." : "Lege dein erstes Konto an – es bleibt privat."} action={<Link href="/finanzen/konten?neu=konto" className="text-[14px] font-medium text-primary">Konto anlegen</Link>} /></Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-[13px] text-muted">Frei verfügbar bis {formatDate(f.month.end)}</p>
                    <p className={`mt-1 text-[40px] font-semibold leading-none tracking-tight num ${f.free.free_cents < 0 ? "text-danger" : ""}`}>{formatCents(f.free.free_cents)}</p>
                    <p className="mt-2 text-[13px] text-muted num">≈ {formatCents(f.daily_free_cents)} pro Tag · {f.days_left} Tage</p>
                  </div>
                  <TxButtons />
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ["Liquides Guthaben", f.liquid_cents],
                    ["Offene Fixkosten", -f.free.open_expenses_cents],
                    ["Rücklagen", -f.free.reserved_cents],
                    ["Budget-Reserve", -f.free.budget_reserved_cents],
                  ].map(([l, v]) => (
                    <div key={l as string} className="rounded-2xl bg-field/70 p-3">
                      <p className="text-[12px] text-muted">{l}</p>
                      <p className="mt-1 text-[15px] font-semibold num">{formatCents(v as number)}</p>
                    </div>
                  ))}
                </div>
                <p className="mt-4 flex items-start gap-2 text-[12px] text-muted">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  Berechnung: gebuchtes Guthaben liquider Konten − noch nicht bezahlte Fixkosten bis Monatsende − Rücklagen − reservierte Budgets. Erwartete Einnahmen ({formatCents(exp.open_cents)}) sind bewusst nicht enthalten.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Konten</CardTitle><Link href="/finanzen/konten" className="text-[12px] font-medium text-primary">Verwalten</Link></CardHeader>
              <CardContent>
                <ul className="space-y-3">
                  {f.accounts.map((a) => (
                    <li key={a.account_id} className="flex items-center justify-between gap-2 text-[14px]">
                      <span className="truncate">{a.name}{!a.is_liquid && <span className="ml-1.5 text-[11px] text-muted">nicht liquide</span>}</span>
                      <span className="num font-medium">{formatCents(a.balance_cents ?? 0)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4 flex justify-between border-t border-line pt-3 text-[14px] font-semibold"><span>Gesamt</span><span className="num">{formatCents(f.total_cents)}</span></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Dieser Monat</CardTitle><span className="text-[12px] text-muted num">{formatDate(f.month.start).slice(0, 6)} – {formatDate(f.month.end).slice(0, 6)}</span></CardHeader>
              <CardContent className="space-y-3 text-[14px]">
                <div className="flex justify-between"><span className="text-muted">Einnahmen</span><Amount cents={f.month_stats.income_cents} /></div>
                <div className="flex justify-between"><span className="text-muted">Ausgaben</span><Amount cents={-f.month_stats.expense_cents} /></div>
                <div className="flex justify-between border-t border-line pt-3 font-semibold"><span>Saldo</span><Amount cents={f.month_stats.net_cents} /></div>
                {f.month_stats.savings_rate !== null && <p className="text-[12px] text-muted">Sparquote {Math.round(f.month_stats.savings_rate * 100)} %</p>}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Offene Fixkosten</CardTitle><Link href="/finanzen/fixkosten" className="text-[12px] font-medium text-primary">Alle</Link></CardHeader>
              <CardContent>
                {f.overdue.length > 0 && (
                  <p className="mb-3 flex items-center gap-2 rounded-xl bg-warning-soft px-3 py-2 text-[12px] text-warning"><AlertTriangle className="size-3.5" />{f.overdue.length} überfällig</p>
                )}
                {f.obligations.length === 0 ? <p className="text-[13px] text-muted">Nichts mehr offen in diesem Monat.</p> : (
                  <ul className="space-y-2.5 text-[14px]">
                    {f.obligations.slice(0, 6).map((o) => (
                      <li key={o.recurring_id + o.due_date} className="flex justify-between gap-2">
                        <span className="truncate">{o.name}<span className="ml-1.5 text-[12px] text-muted">{formatDate(o.due_date).slice(0, 6)}</span></span>
                        <Amount cents={o.amount_cents} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Budgets</CardTitle><Link href="/finanzen/budgets" className="text-[12px] font-medium text-primary">Alle</Link></CardHeader>
              <CardContent>
                {f.budgets.length === 0 ? <p className="text-[13px] text-muted">Noch keine Budgets.</p> : (
                  <ul className="space-y-3">
                    {f.budgets.slice(0, 5).map((b) => (
                      <li key={b.id}>
                        <div className="mb-1 flex justify-between text-[13px]"><span>{b.name}</span><span className="num text-muted">{formatCents(b.spent_cents)} / {formatCents(b.amount_cents)}</span></div>
                        <Progress value={(b.spent_cents / b.amount_cents) * 100} label={b.name} tone={b.level === "over" ? "danger" : b.level === "ok" ? "primary" : "warning"} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-3">
              <CardHeader><CardTitle>Letzte Buchungen</CardTitle><Link href="/finanzen/buchungen" className="text-[12px] font-medium text-primary">Alle Buchungen</Link></CardHeader>
              <CardContent className="px-2 pb-2">
                {f.txs.length === 0 ? <p className="px-3 pb-3 text-[13px] text-muted">Noch keine Buchungen.</p> : (
                  <ul className="divide-y divide-line/70">
                    {f.txs.slice(0, 8).map((t) => (
                      <li key={t.id}>
                        <EditTxButton className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-field/60"
                          tx={{ id: t.id, kind: t.kind, amount_cents: t.amount_cents, account_id: t.account_id!, booked_on: t.booked_on, description: t.description, counterparty: t.counterparty, category_id: t.category_id ?? null, note: t.note, status: t.status }}>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[14px] font-medium">{t.description || t.counterparty || (t.kind === "transfer" ? "Umbuchung" : "Buchung")}</p>
                            <p className="text-[12px] text-muted">{formatDate(t.booked_on)}{t.category_id && ` · ${catName.get(t.category_id) ?? ""}`}{t.status === "pending" && " · vorgemerkt"}</p>
                          </div>
                          <Amount cents={t.amount_cents} kind={t.kind} />
                        </EditTxButton>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </TransactionLauncher>
    </Suspense>
  );
}
