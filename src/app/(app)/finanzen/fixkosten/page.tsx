import { CalendarClock, AlertTriangle } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { loadFinance } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { RecurringActions, RecurringDialog, PayObligation, type RecurringRow } from "@/components/finance/forms";
import { FREQ_LABEL, OBLIGATION_LABEL } from "@/lib/labels";

export const metadata = { title: "Fixkosten" };

const PER_MONTH: Record<string, number> = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, half_yearly: 1 / 6, yearly: 1 / 12 };

export default async function FixedCostsPage() {
  const ctx = await getAppContext();
  const f = await loadFinance(ctx);
  const accounts = f.accounts.map((a) => ({ id: a.account_id!, name: a.name! }));
  const accName = new Map(accounts.map((a) => [a.id, a.name]));
  const rows = f.recurrings as unknown as RecurringRow[];
  const monthly = (r: RecurringRow) => Math.round((r.amount_cents * PER_MONTH[r.frequency]) / r.interval_count);
  const expenses = rows.filter((r) => r.amount_cents < 0);
  const incomes = rows.filter((r) => r.amount_cents > 0);
  const sumExp = expenses.reduce((s, r) => s + monthly(r), 0);
  const sumInc = incomes.reduce((s, r) => s + monthly(r), 0);
  const formProps = { accounts, categories: f.categories, today: f.today };
  const open = [...f.overdue.map((o) => ({ ...o, overdue: true })), ...f.obligations.map((o) => ({ ...o, overdue: false }))];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted num">Monatlich: <strong className="text-fg">{formatCents(Math.abs(sumExp))}</strong> Fixkosten · <strong className="text-fg">{formatCents(sumInc)}</strong> feste Einnahmen</p>
        <RecurringDialog {...formProps} />
      </div>
      {!accounts.length && <Card><EmptyState icon={CalendarClock} title="Erst ein Konto anlegen" text="Fixkosten werden einem Konto zugeordnet." /></Card>}

      {open.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Offen bis {formatDate(f.month.end)}</CardTitle></CardHeader>
          <CardContent className="divide-y divide-line p-0">
            {open.map((o) => (
              <div key={`${o.recurring_id}-${o.due_date}`} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{o.name}</p>
                  <p className="text-[12px] text-muted">
                    {o.overdue ? <span className="inline-flex items-center gap-1 text-danger"><AlertTriangle className="size-3" /> überfällig seit {formatDate(o.due_date)}</span> : `fällig ${formatDate(o.due_date)}`}
                    {o.paid_cents !== 0 && <> · bereits {formatCents(Math.abs(o.paid_cents))} gezahlt</>}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`num font-medium ${o.amount_cents > 0 ? "text-success" : ""}`}>{formatCents(o.amount_cents, "EUR", { sign: true })}</span>
                  <PayObligation o={o} today={f.today} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {[{ title: "Ausgaben", list: expenses }, { title: "Einnahmen", list: incomes }].map(({ title, list }) => list.length > 0 && (
        <Card key={title}>
          <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
          <CardContent className="divide-y divide-line p-0">
            {list.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{r.name} {!r.is_certain && <Badge tone="warning">unsicher</Badge>}</p>
                  <p className="text-[12px] text-muted">
                    {OBLIGATION_LABEL[r.obligation_type]} · {r.interval_count > 1 ? `alle ${r.interval_count} × ` : ""}{FREQ_LABEL[r.frequency]} · {accName.get(r.account_id)}
                    {r.contract_end && <> · Vertragsende {formatDate(r.contract_end)}</>}{r.notice_period && <> · Kündigung {r.notice_period}</>}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className="num font-medium">{formatCents(Math.abs(r.amount_cents))}</p>
                    {r.frequency !== "monthly" && <p className="text-[11px] text-muted num">≈ {formatCents(Math.abs(monthly(r)))}/Monat</p>}
                  </div>
                  <RecurringActions r={r} {...formProps} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ))}
      {accounts.length > 0 && rows.length === 0 && <Card><EmptyState icon={CalendarClock} title="Noch keine Fixkosten" text="Miete, Strom, Versicherungen, Abos – einmal anlegen, immer im Blick." /></Card>}
    </div>
  );
}
