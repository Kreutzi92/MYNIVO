"use client";
import Link from "next/link";
import { Suspense } from "react";
import {
  AlertTriangle, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Banknote, CalendarClock, ChevronRight, CreditCard, Download,
  HandCoins, Info, Landmark, LineChart, Lock, PiggyBank, Plus, Repeat, Scale, Target, Wallet, type LucideIcon,
} from "lucide-react";
import { expectedTotals, mergeFinance, type FinanceData } from "@/lib/data/finance";
import { summarizeFixedCosts } from "@/lib/finance/fixed-costs";
import { PrivateBadge } from "@/components/ui/private-badge";
import { overdraftLevel } from "@/lib/finance/engine";
import { useFinance, usePrivateFinance } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { Amount } from "@/components/finance/amount";
import { FINANCE_MORE } from "@/components/finance/finance-tabs";
import { TransactionLauncher, openTx } from "@/components/finance/transaction-dialog";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { LoadError } from "@/components/shell/load-error";
import { EditTxButton } from "./tx-buttons";

const ACCOUNT_ICON: Record<string, LucideIcon> = {
  checking: Landmark, savings: PiggyBank, call_money: PiggyBank, cash: Banknote, credit_card: CreditCard, paypal: Wallet, custom: Wallet,
};
const ACCOUNT_TYPE: Record<string, string> = {
  checking: "Girokonto", savings: "Sparkonto", call_money: "Tagesgeld", cash: "Bargeld", credit_card: "Kreditkarte", paypal: "PayPal", custom: "Konto",
};
const MORE_ICON: Record<string, LucideIcon> = {
  "/finanzen/fixkosten": CalendarClock, "/finanzen/erwartet": HandCoins, "/finanzen/sparziele": Target,
  "/finanzen/schulden": Scale, "/finanzen/prognose": LineChart, "/finanzen/aufteilung": ArrowLeftRight,
};

/** Abschnitt mit Titel und optionalem Link rechts. */
function Section({ title, href, linkText = "Alle", children, className }: {
  title: string; href?: string; linkText?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={className} aria-label={title}>
      <div className="mb-2.5 flex items-center justify-between px-1">
        <h2 className="text-[16px] font-semibold tracking-tight">{title}</h2>
        {href && <Link href={href} className="flex items-center gap-0.5 text-[13px] font-medium text-primary">{linkText}<ChevronRight className="size-3.5" aria-hidden /></Link>}
      </div>
      {children}
    </section>
  );
}

const DISPO_TONE = { none: "bg-success", ok: "bg-success", used: "bg-warning", high: "bg-[color-mix(in_oklab,var(--warning)_50%,var(--danger))]", over: "bg-danger" } as const;

/** Dispo-Nutzung eines Kontos: Balken + „850 € von 2.000 €“. */
function DispoBar({ balance, limit }: { balance: number; limit: number }) {
  const used = Math.max(0, -balance);
  const level = overdraftLevel(balance, limit);
  return (
    <div className="relative mt-2">
      <div className="h-1.5 overflow-hidden rounded-full bg-field" role="meter" aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used} aria-label="Dispo genutzt">
        <div className={cn("h-full rounded-full", DISPO_TONE[level])} style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-muted num">{used ? `Dispo ${formatCents(used)} von ${formatCents(limit)}` : `Dispo ${formatCents(limit)} frei`}</p>
    </div>
  );
}

const Muted = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-2xl bg-field/70 px-3.5 py-3 text-[13px] text-muted">{children}</p>
);

/** Finanz-Überblick – rendert sofort aus dem lokalen Bestand, aktualisiert im Hintergrund. */
export function FinanceOverview() {
  const p = useDataParams();
  const { data: f, isError } = useFinance();
  const { data: priv } = usePrivateFinance();
  if (!f) return isError ? <LoadError /> : <PageSkeleton header={false} />;
  // Variante A: Kennzahlen gemeinsam, Listen inkl. eigener privater Einträge (🔒)
  const all = mergeFinance(f, p.scope === "family" ? (priv as FinanceData | undefined) ?? null : null);
  const privIds = new Set(all.privateAccountIds);
  const isPrivAcc = (id: string | null | undefined) => !!id && privIds.has(id);
  const accounts = all.accounts.map((a) => ({ id: a.account_id!, name: `${isPrivAcc(a.account_id) ? "🔒 " : ""}${a.name!}` }));
  const hasShared = f.accounts.length > 0;
  const fixedShared = summarizeFixedCosts(f.recurrings, f.today);
  const fixedPriv = all.priv ? summarizeFixedCosts(all.priv.recurrings, f.today) : null;
  const exp = expectedTotals(f.expected, f.today);
  const cat = new Map(f.categories.map((c) => [c.id, c]));
  const family = p.scope === "family";
  const m = f.month_stats;
  const maxFlow = Math.max(m.income_cents, m.expense_cents, 1);
  // Ältere zwischengespeicherte Stände kennen den Dispo noch nicht
  const od = f.overdraft as typeof f.overdraft | undefined;
  // Im Minus sagt „0 € pro Tag“ wenig – dann zeigen, was mit Dispo pro Tag bis Monatsende bleibt
  const dailyWithDispo = od && f.free.free_cents < 0 && od.limit_cents > 0
    ? Math.floor(Math.max(0, od.with_overdraft_cents) / Math.max(1, f.days_left)) : null;

  if (all.accounts.length === 0) {
    return (
      <Card><EmptyState icon={Wallet} title="Noch keine Konten in diesem Bereich" text={family ? "Legt ein gemeinsames Konto an, z. B. eine Haushaltskasse." : "Lege dein erstes Konto an – es bleibt privat."} action={<Link href="/finanzen/konten?neu=konto" className="text-[14px] font-medium text-primary">Konto anlegen</Link>} /></Card>
    );
  }

  return (
    <Suspense>
      <TransactionLauncher accounts={accounts} categories={f.categories} today={f.today}>
        <div className="space-y-6">
          {/* 1 · Was ist frei – und direkt buchen */}
          {!hasShared && (
            <Link href="/finanzen/konten?neu=konto" className="glass-card flex items-center gap-3 rounded-[22px] p-4 active:scale-[0.99]">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Plus className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">Gemeinsames Konto anlegen</span><span className="block text-[12.5px] text-muted">Zum Beispiel eine Haushaltskasse – dann seht ihr zusammen, was frei ist.</span></span>
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          )}
          {hasShared && <section aria-label="Frei verfügbar" className="glass-card relative overflow-hidden rounded-[28px] p-5 lg:p-7">
            <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 size-64 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_35%,transparent),transparent_70%)]" />
            <div className="relative lg:flex lg:items-end lg:justify-between lg:gap-8">
              <div>
                <p className="text-[13px] text-muted">{family ? "Gemeinsam frei" : "Frei verfügbar"} bis {formatDate(f.month.end)}</p>
                <p className={cn("mt-1.5 text-[44px] font-semibold leading-none tracking-tight num lg:text-[52px]", f.free.free_cents < 0 && "text-danger")}>{formatCents(f.free.free_cents)}</p>
                <p className="mt-2 text-[13px] text-muted num">
                  {dailyWithDispo !== null
                    ? <>Mit Dispo ≈ {formatCents(dailyWithDispo)} pro Tag · noch {f.days_left} Tage</>
                    : <>≈ {formatCents(f.daily_free_cents)} pro Tag · noch {f.days_left} Tage</>}
                </p>
                {od && od.limit_cents > 0 && (
                  <p className="mt-1 text-[13px] num">
                    <span className="text-muted">Mit Dispo noch nutzbar: </span>
                    <span className={cn("font-semibold", od.exceeded ? "text-danger" : od.covered_by_overdraft ? "text-warning" : "")}>{formatCents(od.with_overdraft_cents)}</span>
                  </p>
                )}
                {od?.covered_by_overdraft && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-3 py-1 text-[12px] text-warning"><AlertTriangle className="size-3.5" aria-hidden /> Nur noch durch den Dispo gedeckt – das kostet Zinsen</p>
                )}
                {od?.exceeded && (
                  <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-danger-soft px-3 py-1 text-[12px] text-danger"><AlertTriangle className="size-3.5" aria-hidden /> Auch der Dispo reicht bis Monatsende nicht</p>
                )}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3 lg:mt-0 lg:w-[340px]">
                {([
                  ["Ausgabe", ArrowUpRight, "expense", true],
                  ["Einnahme", ArrowDownLeft, "income", false],
                  ["Umbuchung", ArrowLeftRight, "transfer", false],
                ] as const).map(([label, Icon, kind, main]) => (
                  <button key={kind} onClick={() => openTx({ kind })} className="flex flex-col items-center gap-1.5 text-[12.5px] font-medium active:scale-95">
                    <span className={cn("grid size-14 place-items-center rounded-2xl transition",
                      main ? "bg-[linear-gradient(135deg,var(--primary),var(--accent-2))] text-white shadow-[var(--glow)]" : "bg-field text-fg")}>
                      <Icon className="size-6" aria-hidden />
                    </span>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {([
                ["Liquides Guthaben", f.liquid_cents],
                ["Offene Fixkosten", -f.free.open_expenses_cents],
                ["Rücklagen", -f.free.reserved_cents],
                ["Budget-Reserve", -f.free.budget_reserved_cents],
              ] as const).map(([l, v]) => (
                <div key={l} className="rounded-2xl bg-field/70 px-3 py-2.5">
                  <p className="text-[11.5px] text-muted">{l}</p>
                  <p className="mt-0.5 text-[15px] font-semibold num">{formatCents(v)}</p>
                </div>
              ))}
            </div>
            <details className="relative mt-3 text-[12px] text-muted">
              <summary className="flex cursor-pointer list-none items-center gap-1.5"><Info className="size-3.5" aria-hidden /> Wie wird das berechnet?</summary>
              <p className="mt-1.5">Gebuchtes Guthaben liquider Konten − noch nicht bezahlte Fixkosten bis Monatsende − Rücklagen − reservierte Budgets. Erwartete Einnahmen ({formatCents(exp.open_cents)}) sind bewusst nicht enthalten.{family && " Nur gemeinsame Konten – deine privaten stehen getrennt darunter."}</p>
            </details>
          </section>}

          {!hasShared && (
            <div className="grid grid-cols-3 gap-3">
              {([["Ausgabe", ArrowUpRight, "expense"], ["Einnahme", ArrowDownLeft, "income"], ["Umbuchung", ArrowLeftRight, "transfer"]] as const).map(([label, Icon, kind]) => (
                <button key={kind} onClick={() => openTx({ kind })} className="glass-card flex flex-col items-center gap-1.5 rounded-[20px] py-3 text-[12.5px] font-medium active:scale-95">
                  <Icon className="size-5" aria-hidden />{label}
                </button>
              ))}
            </div>
          )}

          {/* 1b · Privater Spielraum (getrennt) + Fixkosten & Abos */}
          <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-3", all.priv && all.priv.accounts.length > 0 && "sm:grid-cols-2")}>
            {all.priv && all.priv.accounts.length > 0 && (
              <Link href="/finanzen/konten" aria-label="Dein privater Spielraum" className="glass-card flex flex-col rounded-[22px] p-4 active:scale-[0.99]">
                <span className="flex items-center gap-2 text-[13px] text-muted"><Lock className="size-3.5" aria-hidden /> Dein privater Spielraum</span>
                <span className={cn("mt-1 text-[26px] font-semibold leading-tight num", all.priv.free.free_cents < 0 && "text-danger")}>{formatCents(all.priv.free.free_cents)}</span>
                <span className="text-[12.5px] text-muted num">≈ {formatCents(all.priv.daily_free_cents)} pro Tag · {all.priv.accounts.length} {all.priv.accounts.length === 1 ? "Konto" : "Konten"}</span>
                <span className="text-[12px] text-muted">Nur für dich sichtbar – zählt nicht ins Gemeinsame</span>
              </Link>
            )}
            <Link href="/finanzen/fixkosten" aria-label="Fixkosten und Abos" className="glass-card flex items-center gap-3 rounded-[22px] p-4 active:scale-[0.99]">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg,var(--primary),var(--accent-2))" }}><Repeat className="size-5" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-muted">Fixkosten & Abos{family ? " · gemeinsam" : ""}</span>
                {fixedShared.count > 0 ? (
                  <>
                    <span className="block text-[20px] font-semibold leading-tight num">{formatCents(fixedShared.monthly_cents)}<span className="text-[13px] font-normal text-muted"> / Monat</span></span>
                    <span className="block text-[12px] text-muted num">{formatCents(fixedShared.yearly_cents)} / Jahr · {fixedShared.abos.count} {fixedShared.abos.count === 1 ? "Abo" : "Abos"} {formatCents(fixedShared.abos.monthly_cents)}</span>
                    {fixedPriv && fixedPriv.count > 0 && <span className="block text-[12px] text-muted num">🔒 dazu privat {formatCents(fixedPriv.monthly_cents)} / Monat</span>}
                  </>
                ) : fixedPriv && fixedPriv.count > 0 ? (
                  <span className="block text-[15px] font-semibold num">🔒 {formatCents(fixedPriv.monthly_cents)} / Monat privat</span>
                ) : (
                  <span className="block text-[14px] font-medium">Miete, Strom, Abos eintragen</span>
                )}
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </div>

          {/* 2 · Konten zum Wischen */}
          {hasShared && <Section title={family ? "Gemeinsame Konten" : "Konten"} href="/finanzen/konten" linkText="Verwalten">
            <div data-no-swipe className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
              {f.accounts.map((a, i) => {
                const Icon = ACCOUNT_ICON[a.type ?? "custom"] ?? Wallet;
                return (
                  <Link key={a.account_id} href="/finanzen/konten"
                    className="glass-card relative flex w-[168px] shrink-0 snap-start flex-col overflow-hidden rounded-[22px] p-4 transition active:scale-[0.97]">
                    <div aria-hidden className="pointer-events-none absolute -right-8 -top-10 size-28 rounded-full"
                      style={{ background: `radial-gradient(circle, color-mix(in oklab, var(${i % 2 ? "--accent-2" : "--primary"}) 35%, transparent), transparent 70%)` }} />
                    <span className="relative grid size-9 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-[18px]" aria-hidden /></span>
                    <p className="relative mt-4 truncate text-[13px] font-medium">{a.name}</p>
                    <p className="relative text-[11.5px] text-muted">{ACCOUNT_TYPE[a.type ?? "custom"]}{!a.is_liquid && " · Rücklage"}</p>
                    <p className={cn("relative mt-2 text-[18px] font-semibold num", (a.balance_cents ?? 0) < 0 && "text-danger")}>{formatCents(a.balance_cents ?? 0)}</p>
                    {(a.credit_limit_cents ?? 0) > 0 && <DispoBar balance={a.balance_cents ?? 0} limit={a.credit_limit_cents ?? 0} />}
                  </Link>
                );
              })}
              <Link href="/finanzen/konten?neu=konto" className="grid w-[120px] shrink-0 snap-start place-items-center rounded-[22px] border border-dashed border-line-strong text-[13px] font-medium text-muted hover:text-fg">
                <span className="flex flex-col items-center gap-2"><Plus className="size-5" aria-hidden /> Konto</span>
              </Link>
            </div>
            <p className="mt-2 px-1 text-[12.5px] text-muted">Gesamt <span className="font-semibold text-fg num">{formatCents(f.total_cents)}</span></p>
          </Section>}

          <div className="grid gap-6 lg:grid-cols-2">
            {/* 3 · Dieser Monat */}
            <Section title="Dieser Monat">
              <Card className="p-4">
                <div className="space-y-3">
                  {([
                    ["Einnahmen", m.income_cents, "bg-success"],
                    ["Ausgaben", m.expense_cents, "bg-danger"],
                  ] as const).map(([l, v, tone]) => (
                    <div key={l}>
                      <div className="mb-1 flex justify-between text-[13px]"><span className="text-muted">{l}</span><span className="font-medium num">{formatCents(v)}</span></div>
                      <div className="h-2.5 overflow-hidden rounded-full bg-field"><div className={cn("h-full rounded-full", tone)} style={{ width: `${(v / maxFlow) * 100}%` }} /></div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-[14px] font-semibold">Saldo</span>
                  <Amount cents={m.net_cents} className="text-[15px]" />
                </div>
                {m.savings_rate !== null && <p className="mt-1 text-[12px] text-muted">Sparquote {Math.round(m.savings_rate * 100)} %</p>}
              </Card>
            </Section>

            {/* 4 · Offene Fixkosten */}
            <Section title="Offene Fixkosten" href="/finanzen/fixkosten">
              <Card className="p-4">
                {all.overdue.length > 0 && (
                  <p className="mb-3 flex items-center gap-2 rounded-xl bg-warning-soft px-3 py-2 text-[12px] text-warning"><AlertTriangle className="size-3.5" aria-hidden />{all.overdue.length} überfällig</p>
                )}
                {all.obligations.length === 0 ? <Muted>Nichts mehr offen in diesem Monat.</Muted> : (
                  <ul className="space-y-2.5">
                    {[...all.obligations].sort((a, b) => (a.due_date < b.due_date ? -1 : 1)).slice(0, 5).map((o) => (
                      <li key={o.recurring_id + o.due_date} className="flex items-center gap-3 text-[14px]">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-field text-center text-[11px] font-semibold leading-tight num">{formatDate(o.due_date).slice(0, 2)}<br />{formatDate(o.due_date).slice(3, 5)}</span>
                        <span className="min-w-0 flex-1 truncate">{family && all.priv?.recurrings.some((r) => r.id === o.recurring_id) && <PrivateBadge className="mr-1" />}{o.name}</span>
                        <Amount cents={o.amount_cents} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </Section>
          </div>

          {/* 5 · Budgets */}
          <Section title="Budgets" href={all.budgets.length ? "/finanzen/budgets" : undefined}>
            {all.budgets.length === 0 ? (
              <Link href="/finanzen/budgets?neu=budget" className="glass-card flex items-center gap-3 rounded-[22px] p-4 active:scale-[0.99]">
                <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><PiggyBank className="size-5" aria-hidden /></span>
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium">Erstes Budget festlegen</span><span className="block text-[12.5px] text-muted">Zum Beispiel für Lebensmittel – mit Warnung bei 75, 90 und 100 %.</span></span>
                <ChevronRight className="size-4 text-muted" aria-hidden />
              </Link>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {all.budgets.slice(0, 4).map((b) => {
                  const pct = (b.spent_cents / Math.max(b.amount_cents, 1)) * 100;
                  return (
                    <Card key={b.id} className="p-4">
                      <div className="mb-2 flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14px] font-medium">{family && !b.household_id && <PrivateBadge className="mr-1" />}{b.name}</span>
                        <span className={cn("text-[12px] font-semibold num", b.level === "over" ? "text-danger" : b.level === "ok" ? "text-muted" : "text-warning")}>{Math.round(pct)} %</span>
                      </div>
                      <Progress value={pct} label={b.name} tone={b.level === "over" ? "danger" : b.level === "ok" ? "primary" : "warning"} />
                      <p className="mt-2 text-[12px] text-muted num">{formatCents(Math.max(b.amount_cents - b.spent_cents, 0))} übrig von {formatCents(b.amount_cents)}</p>
                    </Card>
                  );
                })}
              </div>
            )}
          </Section>

          {/* 6 · Letzte Buchungen */}
          <Section title="Letzte Buchungen" href="/finanzen/buchungen">
            <Card className="p-1.5">
              {all.txs.length === 0 ? <div className="p-2.5"><Muted>Noch keine Buchungen – tippe oben auf „Ausgabe“.</Muted></div> : (
                <ul>
                  {all.txs.slice(0, 8).map((t) => {
                    const c = t.category_id ? cat.get(t.category_id) : undefined;
                    const Icon = t.kind === "income" ? ArrowDownLeft : t.kind === "transfer" ? ArrowLeftRight : ArrowUpRight;
                    return (
                      <li key={t.id}>
                        <EditTxButton className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left hover:bg-field/60 active:bg-field"
                          tx={{ id: t.id, kind: t.kind, amount_cents: t.amount_cents, account_id: t.account_id!, booked_on: t.booked_on, description: t.description, counterparty: t.counterparty, category_id: t.category_id ?? null, note: t.note, status: t.status }}>
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl"
                            style={{ background: `color-mix(in oklab, ${c?.color ?? (t.kind === "income" ? "var(--success)" : "var(--muted)")} 16%, transparent)`, color: c?.color ?? (t.kind === "income" ? "var(--success)" : "var(--muted)") }}>
                            <Icon className="size-[18px]" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[14px] font-medium">{family && isPrivAcc(t.account_id) && <PrivateBadge className="mr-1" />}{t.description || t.counterparty || (t.kind === "transfer" ? "Umbuchung" : "Buchung")}</span>
                            <span className="block truncate text-[12px] text-muted">{formatDate(t.booked_on)}{c && ` · ${c.name}`}{t.status === "pending" && " · vorgemerkt"}</span>
                          </span>
                          <Amount cents={t.amount_cents} kind={t.kind} />
                        </EditTxButton>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </Section>

          {/* 7 · Mehr in Finanzen */}
          <Section title="Mehr in Finanzen">
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {FINANCE_MORE.filter((x) => family || !x.familyOnly).map((x) => {
                const Icon = MORE_ICON[x.href] ?? Wallet;
                return (
                  <Link key={x.href} href={x.href} className="glass-card flex flex-col items-center gap-2 rounded-[20px] px-2 py-3.5 text-[12.5px] font-medium active:scale-95">
                    <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Icon className="size-[18px]" aria-hidden /></span>
                    {x.label}
                  </Link>
                );
              })}
              <a href="/finanzen/export" className="glass-card flex flex-col items-center gap-2 rounded-[20px] px-2 py-3.5 text-[12.5px] font-medium active:scale-95">
                <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Download className="size-[18px]" aria-hidden /></span>
                Export
              </a>
            </div>
          </Section>
        </div>
      </TransactionLauncher>
    </Suspense>
  );
}
