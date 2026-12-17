import Link from "next/link";
import { createContext, useContext } from "react";
import {
  ArrowDownLeft, ArrowUpRight, CalendarDays, CheckCircle2, Droplets, Footprints, HeartPulse, Moon, PiggyBank,
  ChevronRight, Scale, ShoppingCart, Sparkles, Timer, TrendingDown, Utensils, Wallet, AlertTriangle, Cake, Baby, Landmark,
} from "lucide-react";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { expectedTotals } from "@/lib/data/finance";
import type { DashboardData } from "@/lib/data/dashboard";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { Progress, Ring } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { widgetDef } from "@/lib/widgets";
import { MoodQuick } from "./mood-quick";
import { Sparkline } from "./sparkline";

type Ctx = { data: DashboardData; scope: "me" | "family"; userId: string };

/** Farbton je Bereich – auf einen Blick erkennbar, was wozu gehört. */
const ToneCtx = createContext("text-primary bg-primary-soft");
const GROUP_TONE: Record<string, string> = {
  Finanzen: "text-success bg-success-soft",
  Gesundheit: "text-danger bg-danger-soft",
  Organisation: "text-info bg-info-soft",
  Familie: "text-primary bg-primary-soft",
};

function W({ title, href, icon: Icon, children, className, right }: {
  title: string; href?: string; icon: typeof Wallet; children: React.ReactNode; className?: string; right?: React.ReactNode;
}) {
  const tone = useContext(ToneCtx);
  return (
    <section className={cn("glass-card flex h-full flex-col rounded-[var(--radius-card)] p-4 lg:p-5", className)} aria-label={title}>
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex min-w-0 items-center gap-2.5 text-[14.5px] font-semibold tracking-tight">
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", tone)}><Icon className="size-4" aria-hidden /></span>
          <span className="truncate">{title}</span>
        </h2>
        {right ?? (href && (
          <Link href={href} aria-label={`${title} öffnen`} className="grid size-8 shrink-0 place-items-center rounded-full bg-field text-muted transition hover:text-fg active:scale-90">
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ))}
      </header>
      <div className="flex-1">{children}</div>
    </section>
  );
}

/** Freundlicher Leerzustand innerhalb eines Widgets. */
const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="rounded-2xl bg-field/70 px-3.5 py-3 text-[13px] text-muted">{children}</p>
);

const Big = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <p className={cn("text-[28px] font-semibold leading-none tracking-tight num", className)}>{children}</p>
);

function NoFinance() {
  return <EmptyState icon={Wallet} title="Noch keine Konten" text="Lege ein Konto an, um Kennzahlen zu sehen." action={<Link className="text-[13px] font-medium text-primary" href="/finanzen/konten">Konto anlegen</Link>} className="py-4" />;
}

const time = (d: Date) => d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" });
const dayLabel = (d: Date) => d.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });

export function renderWidget(type: string, ctx: Ctx): React.ReactNode {
  const tone = GROUP_TONE[widgetDef(type)?.group ?? ""] ?? GROUP_TONE.Familie;
  return <ToneCtx.Provider value={tone}>{renderInner(type, ctx)}</ToneCtx.Provider>;
}

function renderInner(type: string, { data }: Ctx): React.ReactNode {
  const f = data.finance;
  switch (type) {
    case "finance.free":
      return (
        <W title="Frei verfügbar" href="/finanzen" icon={Wallet}>
          {!f || f.accounts.length === 0 ? <NoFinance /> : (
            <>
              <Big className={f.free.free_cents < 0 ? "text-danger" : undefined}>{formatCents(f.free.free_cents)}</Big>
              <p className="mt-2 text-[13px] text-muted">
                bis {formatDate(f.month.end)} · {f.free.free_cents < 0 && (f.overdraft?.limit_cents ?? 0) > 0
                  ? `mit Dispo ≈ ${formatCents(Math.floor(Math.max(0, f.overdraft.with_overdraft_cents) / Math.max(1, f.days_left)))} pro Tag`
                  : `${formatCents(f.daily_free_cents)} pro Tag`}
              </p>
              {(f.overdraft?.limit_cents ?? 0) > 0 && (
                <p className={cn("mt-1 text-[12.5px] num", f.overdraft.exceeded ? "text-danger" : f.overdraft.covered_by_overdraft ? "text-warning" : "text-muted")}>
                  Mit Dispo noch nutzbar: <span className="font-semibold">{formatCents(f.overdraft.with_overdraft_cents)}</span>
                </p>
              )}
              <dl className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
                <div><dt className="text-muted">Guthaben</dt><dd className="font-medium num">{formatCents(f.liquid_cents)}</dd></div>
                <div><dt className="text-muted">Offen</dt><dd className="font-medium num">{formatCents(-f.free.open_expenses_cents)}</dd></div>
                <div><dt className="text-muted">Reserviert</dt><dd className="font-medium num">{formatCents(-(f.free.reserved_cents + f.free.budget_reserved_cents))}</dd></div>
              </dl>
            </>
          )}
        </W>
      );
    case "finance.balance":
      return (
        <W title="Kontostand" href="/finanzen/konten" icon={Landmark}>
          {!f || f.accounts.length === 0 ? <NoFinance /> : (
            <>
              <Big>{formatCents(f.total_cents)}</Big>
              <p className="mt-2 text-[13px] text-muted">{f.accounts.length} {f.accounts.length === 1 ? "Konto" : "Konten"}</p>
            </>
          )}
        </W>
      );
    case "finance.month": {
      if (!f || f.accounts.length === 0) return <W title="Einnahmen & Ausgaben" icon={TrendingDown}><NoFinance /></W>;
      const m = f.month_stats;
      const max = Math.max(m.income_cents, m.expense_cents, 1);
      return (
        <W title="Dieser Monat" href="/finanzen/buchungen" icon={TrendingDown}>
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-[13px]"><span className="flex items-center gap-1.5"><ArrowDownLeft className="size-3.5 text-success" />Einnahmen</span><span className="font-medium num">{formatCents(m.income_cents)}</span></div>
              <Progress value={(m.income_cents / max) * 100} tone="success" label="Einnahmen" />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[13px]"><span className="flex items-center gap-1.5"><ArrowUpRight className="size-3.5 text-danger" />Ausgaben</span><span className="font-medium num">{formatCents(m.expense_cents)}</span></div>
              <Progress value={(m.expense_cents / max) * 100} tone="danger" label="Ausgaben" />
            </div>
            <p className="text-[12px] text-muted">Vormonat: {formatCents(f.prev_month_stats.expense_cents)} Ausgaben</p>
          </div>
        </W>
      );
    }
    case "finance.upcoming":
      return (
        <W title="Nächste Abbuchungen" href="/finanzen/fixkosten" icon={Timer}>
          {!f || (f.obligations.length === 0 && f.overdue.length === 0) ? (
            <Empty>Keine offenen Fixkosten bis Monatsende.</Empty>
          ) : (
            <ul className="space-y-2.5">
              {f.overdue.slice(0, 2).map((o) => (
                <li key={o.recurring_id + o.due_date} className="flex items-center justify-between text-[14px]">
                  <span className="flex items-center gap-2"><AlertTriangle className="size-3.5 text-warning" />{o.name}</span>
                  <span className="text-danger num">{formatCents(o.amount_cents)}</span>
                </li>
              ))}
              {f.obligations.filter((o) => o.amount_cents < 0).slice(0, 5).map((o) => (
                <li key={o.recurring_id + o.due_date} className="flex items-center justify-between text-[14px]">
                  <span className="min-w-0 truncate">{o.name} <span className="text-[12px] text-muted">· {formatDate(o.due_date).slice(0, 6)}</span></span>
                  <span className="num">{formatCents(o.amount_cents)}</span>
                </li>
              ))}
            </ul>
          )}
        </W>
      );
    case "finance.expected": {
      const t = f ? expectedTotals(f.expected, f.today) : null;
      return (
        <W title="Erwartete Einnahmen" href="/finanzen/erwartet" icon={ArrowDownLeft}>
          {!t || t.open_cents === 0 ? <Empty>Keine offenen Eingänge.</Empty> : (
            <>
              <Big className="text-[22px]">{formatCents(t.open_cents)}</Big>
              <p className="mt-2 text-[12px] text-muted">Nicht im verfügbaren Geld enthalten{t.overdue.length ? ` · ${t.overdue.length} überfällig` : ""}</p>
            </>
          )}
        </W>
      );
    }
    case "finance.daily":
      return (
        <W title="Tagesbudget" href="/finanzen/budgets" icon={Wallet}>
          {!f || f.accounts.length === 0 ? <NoFinance /> : (
            <><Big className="text-[22px]">{formatCents(f.daily_free_cents)}</Big><p className="mt-2 text-[12px] text-muted">noch {f.days_left} Tage im Finanzmonat</p></>
          )}
        </W>
      );
    case "finance.savings_rate": {
      const r = f?.month_stats.savings_rate;
      return (
        <W title="Sparquote" icon={PiggyBank}>
          {r === null || r === undefined ? <Empty>Noch keine Einnahmen in diesem Monat.</Empty> : (
            <div className="flex items-center gap-4">
              <Ring value={Math.max(0, r * 100)} tone={r >= 0.1 ? "success" : r >= 0 ? "warning" : "danger"} size={64}>{Math.round(r * 100)} %</Ring>
              <p className="text-[13px] text-muted">vom Einkommen nicht ausgegeben</p>
            </div>
          )}
        </W>
      );
    }
    case "finance.debt": {
      const debts = f?.debts ?? [];
      const orig = debts.reduce((s, d) => s + d.original_cents, 0);
      const rem = debts.reduce((s, d) => s + d.projection.remaining_cents, 0);
      const latest = debts.map((d) => d.projection.payoff_date).filter(Boolean).sort().at(-1);
      return (
        <W title="Schulden" href="/finanzen/schulden" icon={Landmark}>
          {!debts.length ? <Empty>Keine offenen Schulden erfasst.</Empty> : (
            <>
              <Big className="text-[22px]">{formatCents(rem)}</Big>
              <Progress className="mt-3" value={orig ? ((orig - rem) / orig) * 100 : 0} tone="success" label="Tilgungsfortschritt" />
              <p className="mt-2 text-[12px] text-muted">{latest ? `Schuldenfrei voraussichtlich ${formatDate(latest)}` : "Rate deckt die Zinsen nicht"}</p>
            </>
          )}
        </W>
      );
    }
    case "finance.budgets":
    case "family.budget": {
      const budgets = f?.budgets ?? [];
      return (
        <W title={type === "family.budget" ? "Haushaltsbudget" : "Budgets"} href="/finanzen/budgets" icon={Wallet}>
          {!budgets.length ? <Empty>Noch keine Budgets angelegt.</Empty> : (
            <ul className="space-y-3">
              {budgets.slice(0, 4).map((b) => (
                <li key={b.id}>
                  <div className="mb-1 flex justify-between text-[13px]">
                    <span className="truncate">{b.name}</span>
                    <span className="num text-muted"><span className="text-fg">{formatCents(b.spent_cents)}</span> / {formatCents(b.amount_cents)}</span>
                  </div>
                  <Progress value={(b.spent_cents / b.amount_cents) * 100} label={b.name}
                    tone={b.level === "over" ? "danger" : b.level === "warn90" || b.level === "warn75" ? "warning" : "primary"} />
                </li>
              ))}
            </ul>
          )}
        </W>
      );
    }
    case "family.savings": {
      const goals = f?.savings ?? [];
      return (
        <W title="Sparziele" href="/finanzen/sparziele" icon={PiggyBank}>
          {!goals.length ? <Empty>Noch keine Sparziele.</Empty> : (
            <ul className="space-y-3">
              {goals.slice(0, 3).map((g) => (
                <li key={g.id}>
                  <div className="mb-1 flex justify-between text-[13px]"><span>{g.name}</span><span className="num text-muted">{Math.round((g.saved_cents / g.target_cents) * 100)} %</span></div>
                  <Progress value={(g.saved_cents / g.target_cents) * 100} tone="success" label={g.name} />
                </li>
              ))}
            </ul>
          )}
        </W>
      );
    }
    case "org.today":
    case "org.week":
    case "family.kids": {
      const today = data.today;
      let occ = data.occurrences.map((o) => ({ ...o, start: new Date(o.start), end: new Date(o.end) }));
      if (type === "org.today") occ = occ.filter((o) => o.start.toISOString().slice(0, 10) <= today && o.end.toISOString().slice(0, 10) >= today);
      else occ = occ.filter((o) => o.end.toISOString().slice(0, 10) >= today);
      if (type === "family.kids") occ = occ.filter((o) => o.event.category === "kids" || o.event.child_id);
      const title = type === "org.today" ? "Heute" : type === "family.kids" ? "Kindertermine" : "Nächste 7 Tage";
      return (
        <W title={title} href="/kalender" icon={type === "family.kids" ? Baby : CalendarDays}>
          {!occ.length ? <Empty>{type === "org.today" ? "Keine Termine heute. Genieß den Tag." : "Keine Termine."}</Empty> : (
            <ul className="space-y-2">
              {occ.slice(0, 6).map((o) => (
                <li key={o.key} className="flex items-center gap-3">
                  <span className="h-8 w-1 rounded-full" style={{ background: o.event.calendar?.color ?? "var(--primary)" }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium">{o.event.title}</p>
                    <p className="text-[12px] text-muted num">{type !== "org.today" && `${dayLabel(o.start)} · `}{o.event.all_day ? "ganztägig" : `${time(o.start)}–${time(o.end)}`}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </W>
      );
    }
    case "org.tasks":
    case "family.chores": {
      const tasks = type === "family.chores" ? data.tasks.filter((t) => t.chore_id || t.assignee_id) : data.tasks;
      return (
        <W title={type === "family.chores" ? "Gemeinsame Aufgaben" : "Offene Aufgaben"} href="/aufgaben" icon={CheckCircle2}>
          {!tasks.length ? <Empty>Alles erledigt.</Empty> : (
            <ul className="space-y-2">
              {tasks.slice(0, 6).map((t) => {
                const overdue = t.due_at && t.due_at.slice(0, 10) < data.today;
                return (
                  <li key={t.id} className="flex items-center gap-2.5 text-[14px]">
                    <span className={cn("size-2 shrink-0 rounded-full", t.priority === "urgent" ? "bg-danger" : t.priority === "high" ? "bg-warning" : "bg-line-strong")} />
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    {t.due_at && <span className={cn("text-[12px] num", overdue ? "text-danger" : "text-muted")}>{formatDate(t.due_at.slice(0, 10)).slice(0, 6)}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </W>
      );
    }
    case "org.overdue": {
      const n = data.tasks.filter((t) => t.due_at && t.due_at.slice(0, 10) < data.today).length;
      return (
        <W title="Überfällig" href="/aufgaben" icon={AlertTriangle}>
          <Big className={n ? "text-danger" : "text-success"}>{n}</Big>
          <p className="mt-2 text-[12px] text-muted">{n ? "Aufgaben warten auf dich" : "Nichts überfällig"}</p>
        </W>
      );
    }
    case "org.shopping": {
      const l = data.shopping;
      const open = l?.shopping_items.filter((i) => !i.checked) ?? [];
      return (
        <W title={l?.name ?? "Einkaufsliste"} href="/einkaufen" icon={ShoppingCart} right={l ? <Badge tone="primary">{open.length} offen</Badge> : undefined}>
          {!l ? <Empty>Noch keine Einkaufsliste.</Empty> : !open.length ? <Empty>Alles eingekauft.</Empty> : (
            <ul className="columns-2 gap-4 text-[14px]">
              {open.slice(0, 10).map((i) => <li key={i.id} className="truncate py-0.5">{i.name}{i.quantity !== 1 && <span className="text-muted num"> · {String(i.quantity).replace(".", ",")}{i.unit ? ` ${i.unit}` : ""}</span>}</li>)}
            </ul>
          )}
        </W>
      );
    }
    case "org.birthdays": {
      const upcoming = data.children
        .filter((c) => c.birthday)
        .map((c) => {
          const [, m, d] = c.birthday!.split("-");
          let next = `${data.today.slice(0, 4)}-${m}-${d}`;
          if (next < data.today) next = `${+data.today.slice(0, 4) + 1}-${m}-${d}`;
          return { name: c.first_name, next };
        })
        .sort((a, b) => a.next.localeCompare(b.next));
      return (
        <W title="Geburtstage" icon={Cake}>
          {!upcoming.length ? <Empty>Keine Geburtstage hinterlegt.</Empty> : (
            <ul className="space-y-1.5 text-[14px]">{upcoming.slice(0, 4).map((u) => <li key={u.name} className="flex justify-between"><span>{u.name}</span><span className="text-muted num">{formatDate(u.next)}</span></li>)}</ul>
          )}
        </W>
      );
    }
    case "family.meals": {
      const slots: Record<string, string> = { breakfast: "Frühstück", lunch: "Mittag", dinner: "Abendessen", snack: "Snack" };
      return (
        <W title="Essensplan" href="/essen" icon={Utensils}>
          {!data.meals.length ? <Empty>Noch nichts geplant.</Empty> : (
            <ul className="space-y-1.5 text-[14px]">
              {data.meals.slice(0, 5).map((m) => (
                <li key={m.id} className="flex justify-between gap-2"><span className="truncate">{m.recipe?.title ?? m.title}</span><span className="shrink-0 text-[12px] text-muted">{formatDate(m.plan_date).slice(0, 6)} · {slots[m.slot]}</span></li>
              ))}
            </ul>
          )}
        </W>
      );
    }
    case "health.checkin":
      return (
        <W title="Wie fühlst du dich heute?" href="/gesundheit" icon={Sparkles}>
          <MoodQuick today={data.today} current={data.moods.find((m) => m.entry_date === data.today)?.mood ?? null} />
        </W>
      );
    case "health.mood": {
      const moods = data.moods;
      return (
        <W title="Stimmung & Energie" href="/gesundheit" icon={Sparkles}>
          {!moods.length ? <Empty>Noch keine Check-ins.</Empty> : (
            <Sparkline points={moods.map((m) => ({ x: m.entry_date, y: m.mood }))} secondary={moods.map((m) => ({ x: m.entry_date, y: m.energy ?? null }))} min={1} max={5} />
          )}
        </W>
      );
    }
    case "health.weight":
    case "health.vitals":
    case "health.sleep":
    case "health.steps":
    case "health.water": {
      const metric = { "health.weight": "weight_kg", "health.vitals": "resting_hr", "health.sleep": "sleep_hours", "health.steps": "steps", "health.water": "water_ml" }[type]!;
      const rows = data.health.filter((h) => h.metric === metric);
      const latest = rows[0];
      const icon = { "health.weight": Scale, "health.vitals": HeartPulse, "health.sleep": Moon, "health.steps": Footprints, "health.water": Droplets }[type]!;
      const title = { "health.weight": "Körpergewicht", "health.vitals": "Ruhepuls", "health.sleep": "Schlaf", "health.steps": "Schritte", "health.water": "Trinkmenge" }[type]!;
      const unit = { weight_kg: " kg", resting_hr: " bpm", sleep_hours: " h", steps: "", water_ml: " ml" }[metric];
      const bp = type === "health.vitals" ? data.health.find((h) => h.metric === "blood_pressure") : null;
      return (
        <W title={title} href="/gesundheit" icon={icon}>
          {!latest && !bp ? <Empty>Noch kein Wert erfasst.</Empty> : (
            <>
              {latest && <Big className="text-[24px]">{Number(latest.value).toLocaleString("de-DE")}{unit}</Big>}
              {bp && <p className="mt-1 text-[13px] text-muted num">Blutdruck {Number(bp.value)}/{Number(bp.value2)}</p>}
              {rows.length > 1 && <div className="mt-3"><Sparkline points={[...rows].reverse().slice(-14).map((r) => ({ x: r.recorded_on, y: Number(r.value) }))} /></div>}
            </>
          )}
        </W>
      );
    }
    default:
      return <W title="Widget" icon={Sparkles}><p className="text-[13px] text-muted">Unbekanntes Widget.</p></W>;
  }
}
