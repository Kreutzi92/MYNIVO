import { CalendarClock, AlertTriangle, Repeat } from "lucide-react";
import { getAppContext, scopeFilter } from "@/lib/server/context";
import { contractDates } from "@/lib/finance/contracts";
import { loadFinanceMerged } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PrivateBadge } from "@/components/ui/private-badge";
import { RecurringActions, RecurringDialog, PayObligation, type RecurringRow } from "@/components/finance/forms";
import { FREQ_LABEL, OBLIGATION_LABEL } from "@/lib/labels";
import { groupOf, monthlyCents, summarizeFixedCosts, FIXED_GROUPS, type FixedCostSummary } from "@/lib/finance/fixed-costs";
import { cn } from "@/lib/utils";

export const metadata = { title: "Fixkosten & Abos" };

const GROUP_TONE: Record<string, string> = {
  wohnen: "var(--primary)", kommunikation: "#06b6d4", abos: "var(--accent-2)", versicherung: "#10b981",
  mobilitaet: "#f59e0b", kredite: "#ef4444", sonstiges: "var(--muted)",
};

function SummaryHero({ sum, title, family }: { sum: FixedCostSummary; title: string; family: boolean }) {
  return (
    <section aria-label={title} className="glass-card relative overflow-hidden rounded-[28px] p-5 lg:p-7">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--accent-2)_35%,transparent),transparent_70%)]" />
      <div className="relative">
        <p className="text-[13px] text-muted">{title}</p>
        <p className="mt-1.5 text-[40px] font-semibold leading-none tracking-tight num lg:text-[48px]">{formatCents(sum.monthly_cents)}<span className="ml-1.5 text-[16px] font-medium text-muted">/ Monat</span></p>
        <p className="mt-2 text-[13px] text-muted num">{formatCents(sum.yearly_cents)} im Jahr · {sum.count} Posten</p>
        {sum.share_of_income !== null && (
          <p className="mt-1 text-[13px] num">
            <span className={cn("font-semibold", sum.share_of_income > 0.7 ? "text-danger" : sum.share_of_income > 0.5 ? "text-warning" : "text-fg")}>{Math.round(sum.share_of_income * 100)} %</span>
            <span className="text-muted"> {family ? "eurer" : "deiner"} festen Einnahmen · danach bleiben </span>
            <span className={cn("font-semibold", sum.left_after_fixed_cents < 0 && "text-danger")}>{formatCents(sum.left_after_fixed_cents)}</span>
          </p>
        )}

        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-field/70 px-3 py-2.5">
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted"><Repeat className="size-3.5" aria-hidden /> Abos & Mitgliedschaften</p>
            <p className="mt-0.5 text-[15px] font-semibold num">{formatCents(sum.abos.monthly_cents)}<span className="text-[12px] font-normal text-muted"> / Monat</span></p>
            <p className="text-[11.5px] text-muted num">{sum.abos.count} {sum.abos.count === 1 ? "Abo" : "Abos"} · {formatCents(sum.abos.yearly_cents)} / Jahr</p>
          </div>
          <div className="rounded-2xl bg-field/70 px-3 py-2.5">
            <p className="text-[11.5px] text-muted">Feste Einnahmen</p>
            <p className="mt-0.5 text-[15px] font-semibold num text-success">{formatCents(sum.income_monthly_cents)}<span className="text-[12px] font-normal text-muted"> / Monat</span></p>
            <p className="text-[11.5px] text-muted">Gehalt, Kindergeld …</p>
          </div>
        </div>

        {sum.groups.length > 0 && (
          <div className="mt-5 space-y-2.5">
            {sum.groups.map((g) => (
              <div key={g.key}>
                <div className="mb-1 flex justify-between gap-2 text-[13px]">
                  <span>{g.label} <span className="text-muted">· {g.count}</span></span>
                  <span className="font-medium num">{formatCents(g.monthly_cents)}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-field">
                  <div className="h-full rounded-full" style={{ width: `${(g.monthly_cents / Math.max(sum.monthly_cents, 1)) * 100}%`, background: GROUP_TONE[g.key] }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default async function FixedCostsPage() {
  const ctx = await getAppContext();
  const [f, { data: vehicleRows }] = await Promise.all([
    loadFinanceMerged(ctx),
    scopeFilter(ctx.supabase.from("vehicles").select("id, name").eq("archived", false), ctx).order("name"),
  ]);
  const vehicles = vehicleRows ?? [];
  const vehicleName = new Map(vehicles.map((v) => [v.id, v.name]));
  const family = ctx.scope === "family";
  const privIds = new Set(f.privateAccountIds);
  const accounts = f.accounts.map((a) => ({ id: a.account_id!, name: `${privIds.has(a.account_id!) ? "🔒 " : ""}${a.name!}` }));
  const accName = new Map(f.accounts.map((a) => [a.account_id!, a.name!]));
  const rows = f.recurrings as unknown as RecurringRow[];
  const isPriv = (r: { account_id: string }) => family && privIds.has(r.account_id);
  const sharedRows = rows.filter((r) => !isPriv(r));
  const privRows = rows.filter(isPriv);
  const sharedSum = summarizeFixedCosts(sharedRows, f.today);
  const privSum = privRows.length ? summarizeFixedCosts(privRows, f.today) : null;
  const formProps = { accounts, categories: f.categories, today: f.today, vehicles };
  const open = [...f.overdue.map((o) => ({ ...o, overdue: true })), ...f.obligations.map((o) => ({ ...o, overdue: false }))]
    .sort((a, b) => (a.due_date < b.due_date ? -1 : 1));
  const ending = [...sharedSum.ending_soon, ...(privSum?.ending_soon ?? [])];
  const running = (r: RecurringRow) => !r.end_date || r.end_date >= f.today;
  const recByid = new Map(rows.map((r) => [r.id, r]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] text-muted">Alles, was regelmäßig abgeht – zusammengerechnet.</p>
        <RecurringDialog {...formProps} />
      </div>

      {!accounts.length ? (
        <Card><EmptyState icon={CalendarClock} title="Erst ein Konto anlegen" text="Fixkosten und Abos werden einem Konto zugeordnet, damit „frei verfügbar“ stimmt." /></Card>
      ) : rows.length === 0 ? (
        <Card><EmptyState icon={Repeat} title="Noch keine Fixkosten oder Abos" text="Trag Miete, Strom, Handy, Streaming, Versicherungen und Mitgliedschaften ein – die App rechnet alles auf Monat und Jahr um und zieht offene Beträge von „frei verfügbar“ ab." /></Card>
      ) : (
        <>
          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-4", privSum && "lg:grid-cols-[1.4fr_1fr]")}>
            <SummaryHero sum={sharedSum} family={family} title={family ? "Gemeinsame Fixkosten & Abos" : "Deine Fixkosten & Abos"} />
            {privSum && <SummaryHero sum={privSum} family={false} title="🔒 Deine privaten Fixkosten & Abos" />}
          </div>

          {ending.length > 0 && (
            <Card className="border-warning/40">
              <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className="size-4 text-warning" aria-hidden /> Bald kündigen oder wechseln?</CardTitle></CardHeader>
              <CardContent className="space-y-2 pt-0 text-[14px]">
                {ending.map((r) => {
                  const full = recByid.get(r.id);
                  return (
                    <p key={r.id} className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-medium">{r.name}{r.vehicle_id && vehicleName.get(r.vehicle_id) && <span className="font-normal text-muted"> · 🚗 {vehicleName.get(r.vehicle_id)}</span>}</span>
                      <span className="text-[13px] text-muted">
                        {r.act_by !== r.contract_next_end ? <>kündigen bis <strong className="text-fg">{formatDate(r.act_by!)}</strong> · endet {formatDate(r.contract_next_end!)}</> : <>endet {formatDate(r.contract_next_end!)}</>}
                        {full?.notice_period && ` · Frist ${full.notice_period}`}
                      </span>
                    </p>
                  );
                })}
                <p className="text-[12px] text-muted">Jetzt prüfen, ob du kündigen oder wechseln willst – sonst verlängert sich der Vertrag oft automatisch.</p>
              </CardContent>
            </Card>
          )}

          {open.length > 0 && (
            <Card>
              <CardHeader><CardTitle>Noch offen bis {formatDate(f.month.end)}</CardTitle></CardHeader>
              <CardContent className="divide-y divide-line p-0">
                {open.slice(0, 6).map((o) => <OpenRow key={`${o.recurring_id}-${o.due_date}`} o={o} />)}
                {open.length > 6 && (
                  <details>
                    <summary className="cursor-pointer list-none px-5 py-3 text-[13.5px] font-medium text-primary">Alle {open.length} offenen anzeigen</summary>
                    <div className="divide-y divide-line border-t border-line">
                      {open.slice(6).map((o) => <OpenRow key={`${o.recurring_id}-${o.due_date}`} o={o} />)}
                    </div>
                  </details>
                )}
              </CardContent>
            </Card>
          )}

          {(Object.keys(FIXED_GROUPS) as (keyof typeof FIXED_GROUPS)[]).map((key) => {
            const list = rows.filter((r) => r.amount_cents < 0 && groupOf(r.obligation_type) === key)
              .sort((a, b) => Number(running(b)) - Number(running(a)) || monthlyCents(a) - monthlyCents(b));
            if (!list.length) return null;
            return <RecurringList key={key} title={FIXED_GROUPS[key].label} list={list} />;
          })}
          {rows.some((r) => r.amount_cents > 0) && <RecurringList title="Feste Einnahmen" list={rows.filter((r) => r.amount_cents > 0)} />}
        </>
      )}
    </div>
  );

  function OpenRow({ o }: { o: (typeof open)[number] }) {
    const r = recByid.get(o.recurring_id);
    return (
      <div className="flex items-center justify-between gap-3 px-5 py-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate font-medium">{r && isPriv(r) && <PrivateBadge />}<span className="truncate">{o.name}</span></p>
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
    );
  }

  function RecurringList({ title, list }: { title: string; list: RecurringRow[] }) {
    return (
      <Card>
        <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
        <CardContent className="divide-y divide-line p-0">
          {list.map((r) => {
            const ended = !running(r);
            return (
              <div key={r.id} className={cn("flex items-center justify-between gap-3 px-5 py-3", ended && "opacity-55")}>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate font-medium">
                    {isPriv(r) && <PrivateBadge />}<span className="truncate">{r.name}</span>
                    {!r.is_certain && <Badge tone="warning">unsicher</Badge>}{ended && <Badge>beendet</Badge>}
                  </p>
                  <p className="truncate text-[12px] text-muted">
                    {OBLIGATION_LABEL[r.obligation_type]} · {r.interval_count > 1 ? `alle ${r.interval_count} × ` : ""}{FREQ_LABEL[r.frequency]} · {accName.get(r.account_id)}
                    {r.vehicle_id && vehicleName.get(r.vehicle_id) && <> · 🚗 {vehicleName.get(r.vehicle_id)}</>}
                    {(() => { const d = contractDates(r.contract_end, r.notice_months ?? null, f.today); return d ? <> · kündbar bis {formatDate(d.deadline)}</> : r.contract_end ? <> · bis {formatDate(r.contract_end)}</> : null; })()}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-right">
                    <p className={cn("num font-medium", r.amount_cents > 0 && "text-success")}>{formatCents(Math.abs(r.amount_cents))}</p>
                    {(r.frequency !== "monthly" || r.interval_count > 1) && <p className="text-[11px] text-muted num">≈ {formatCents(Math.abs(monthlyCents(r)))}/Monat</p>}
                  </div>
                  <RecurringActions r={r} {...formProps} />
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    );
  }
}
