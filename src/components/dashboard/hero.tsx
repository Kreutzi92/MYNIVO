"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight, CalendarDays, CalendarPlus, CheckCircle2, ListPlus, ShoppingCart, StickyNote, UserPlus, Wallet, Lock,
} from "lucide-react";
import { useHouseholdMembers } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import type { DashboardData } from "@/lib/data/dashboard";
import { Avatar } from "@/components/shell/avatar";
import { Eyebrow } from "@/components/shell/page-header";
import { formatCents } from "@/lib/money";
import { addDays } from "@/lib/dates";
import { cn } from "@/lib/utils";

const CHIPS = [
  { label: "Ausgabe", module: "finance", href: "/finanzen?neu=ausgabe", icon: ArrowUpRight, tone: "text-danger bg-danger-soft" },
  { label: "Einkauf", module: "shopping", href: "/einkaufen?neu=artikel", icon: ShoppingCart, tone: "text-success bg-success-soft" },
  { label: "Termin", module: "calendar", href: "/kalender?neu=termin", icon: CalendarPlus, tone: "text-info bg-info-soft" },
  { label: "Aufgabe", module: "tasks", href: "/aufgaben?neu=aufgabe", icon: ListPlus, tone: "text-primary bg-primary-soft" },
  { label: "Notiz", module: "notes", href: "/notizen?neu=notiz", icon: StickyNote, tone: "text-warning bg-warning-soft" },
] as const;

/** Welche Daten die Kopfzeile der Übersicht braucht – zusätzlich zu den sichtbaren Widgets. */
export function heroTypes(p: { enabledModules: string[]; householdId: string | null; level: number }) {
  const on = (m: string) => p.enabledModules.includes(m);
  return [
    on("finance") && (!p.householdId || p.level >= 3) ? "finance.free" : null,
    on("calendar") ? "org.week" : null,
    on("tasks") ? "org.tasks" : null,
    on("shopping") ? "org.shopping" : null,
    on("meals") ? "family.meals" : null,
  ].filter((t): t is string => !!t);
}

function greet(h: number) {
  if (h >= 5 && h < 11) return "Guten Morgen";
  if (h >= 11 && h < 17) return "Schönen Tag";
  if (h >= 17 && h < 22) return "Guten Abend";
  return "Gute Nacht";
}

const dayOf = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
const hm = (iso: string, tz: string) => new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: tz });

/** Kopf der Übersicht: Begrüßung, Kennzahlen und „euer Tag“ als dunkle Live-Karte. */
export function DashboardHero({ scope, data }: { scope: "me" | "family"; data?: DashboardData }) {
  const p = useDataParams();
  const tz = p.timezone;
  const family = scope === "family";
  const [hour, setHour] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setHour(Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: tz }).format(new Date())));
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [tz]);

  const today = data?.today ?? new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const occ = data?.occurrences ?? [];
  const onDay = (d: string) => occ.filter((o) => dayOf(o.start, tz) <= d && dayOf(o.end, tz) >= d);
  const todayCount = onDay(today).length;
  const chips = CHIPS.filter((c) => p.enabledModules.includes(c.module));

  return (
    <section className="mb-6 grid gap-5 lg:mb-8 xl:grid-cols-[minmax(0,1fr)_380px] xl:grid-rows-[auto_1fr]">
      <div className="min-w-0 xl:col-start-1 xl:row-start-1">
        <div className="flex flex-wrap items-center gap-2.5">
          {p.enabledModules.includes("calendar") && (
            <Eyebrow tone={todayCount ? "success" : "primary"}>{todayCount ? `${todayCount} ${todayCount === 1 ? "Termin" : "Termine"} heute` : "Heute nichts im Kalender"}</Eyebrow>
          )}
          <span className="text-[13px] text-muted" suppressHydrationWarning>{hour === null ? "\u00a0" : `${greet(hour)} – hier ist ${family ? "euer" : "dein"} Tag`}</span>
        </div>
        <h1 className="mt-4 text-[40px] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-[52px] lg:text-[64px]">
          Willkommen zurück,<br />
          <span className="accent-word text-[1.12em]">{p.firstName || "schön, dass du da bist"}</span>
        </h1>

        {chips.length > 0 && (
          <nav aria-label="Schnellaktionen" className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">
            {chips.map((c) => (
              <Link key={c.href} href={c.href}
                className="glass-card flex shrink-0 items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-[13.5px] font-medium transition hover:-translate-y-0.5 active:scale-95">
                <span className={cn("grid size-8 place-items-center rounded-full", c.tone)}><c.icon className="size-4" aria-hidden /></span>
                {c.label}
              </Link>
            ))}
          </nav>
        )}

      </div>

      {/* Mobil direkt unter der Begrüßung, Desktop rechts über die ganze Höhe */}
      <div className="xl:col-start-2 xl:row-span-2 xl:row-start-1">
        <LiveCard family={family} data={data} today={today} onDay={onDay} tz={tz} />
      </div>

      <div className="min-w-0 xl:col-start-1 xl:row-start-2">
        <Kpis data={data} today={today} onDay={onDay} />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function StatCard({ icon: Icon, label, value, sub, tone, href, bars, subTone }: {
  icon: typeof Wallet; label: string; value: React.ReactNode; sub: React.ReactNode; tone: string; href: string;
  bars?: number[]; subTone?: "danger" | "success" | "muted";
}) {
  const max = Math.max(1, ...(bars ?? []));
  return (
    <Link href={href} className="glass-card group flex min-h-[132px] flex-col rounded-[var(--radius-card)] p-4 transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)] lg:p-5">
      <span className="flex items-center gap-2 text-[12.5px] font-medium leading-tight text-muted lg:text-[13px]">
        <span className={cn("grid size-7 place-items-center rounded-lg", tone)}><Icon className="size-3.5" aria-hidden /></span>{label}
      </span>
      <div className="mt-auto flex items-end justify-between gap-2 pt-4">
        <div className="min-w-0">
          <p className="truncate text-[22px] font-semibold leading-none tracking-[-0.03em] num sm:text-[28px] lg:text-[32px]">{value}</p>
          <p className={cn("mt-2 truncate text-[12px]", subTone === "danger" ? "text-danger" : subTone === "success" ? "text-success" : "text-muted")}>{sub}</p>
        </div>
        {bars && bars.some((b) => b > 0) && (
          <div className="hidden h-10 shrink-0 items-end gap-[3px] sm:flex" aria-hidden>
            {bars.map((b, i) => (
              <span key={i} className={cn("w-[5px] rounded-full", i === 0 ? "bg-primary" : "bg-primary/35")} style={{ height: `${Math.max(12, (b / max) * 100)}%` }} />
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}

function Kpis({ data, today, onDay }: { data?: DashboardData; today: string; onDay: (d: string) => unknown[] }) {
  const p = useDataParams();
  if (!data) {
    return <div className="grid grid-cols-2 gap-3 lg:gap-4 2xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-[148px] rounded-[var(--radius-card)]" />)}</div>;
  }
  const cards: React.ReactNode[] = [];
  const f = data.finance;
  if (f && f.accounts.length) {
    cards.push(<StatCard key="f" icon={Wallet} label="Frei bis Monatsende" tone="text-success bg-success-soft" href="/finanzen"
      value={<span className={f.free.free_cents < 0 ? "text-danger" : undefined}>{formatCents(f.free.free_cents)}</span>}
      sub={`≈ ${formatCents(f.daily_free_cents)} pro Tag`} />);
  }
  if (p.enabledModules.includes("calendar")) {
    const week = Array.from({ length: 7 }, (_, i) => onDay(addDays(today, i)).length);
    const next = week.reduce((a, b) => a + b, 0);
    cards.push(<StatCard key="c" icon={CalendarDays} label="Termine heute" tone="text-info bg-info-soft" href="/kalender"
      value={week[0]} sub={`${next} in den nächsten 7 Tagen`} bars={week} />);
  }
  if (p.enabledModules.includes("tasks")) {
    const overdue = data.tasks.filter((t) => t.due_at && t.due_at.slice(0, 10) < today).length;
    cards.push(<StatCard key="t" icon={CheckCircle2} label="Offene Aufgaben" tone="text-primary bg-primary-soft" href="/aufgaben"
      value={data.tasks.length} sub={overdue ? `${overdue} überfällig` : "nichts überfällig"} subTone={overdue ? "danger" : "success"} />);
  }
  if (p.enabledModules.includes("shopping")) {
    const open = data.shopping?.shopping_items.filter((i) => !i.checked).length ?? 0;
    cards.push(<StatCard key="s" icon={ShoppingCart} label="Einkaufsliste" tone="text-warning bg-warning-soft" href="/einkaufen"
      value={open} sub={data.shopping ? `offen auf „${data.shopping.name}“` : "noch keine Liste"} />);
  }
  if (!cards.length) return null;
  return <div className="grid grid-cols-2 gap-3 lg:gap-4 2xl:grid-cols-4">{cards}</div>;
}

/* ------------------------------------------------------------------ */

function LiveCard({ family, data, today, onDay, tz }: {
  family: boolean; data?: DashboardData; today: string; tz: string;
  onDay: (d: string) => DashboardData["occurrences"];
}) {
  const p = useDataParams();
  const { data: members } = useHouseholdMembers();
  const [tab, setTab] = useState<0 | 1>(0);
  const day = tab === 0 ? today : addDays(today, 1);
  const events = data ? onDay(day).sort((a, b) => a.start.localeCompare(b.start)) : [];
  const tasksDue = data?.tasks.filter((t) => t.due_at && dayOf(t.due_at, tz) === day).length ?? 0;
  const meal = data?.meals.find((m) => m.plan_date === day && m.slot === "dinner") ?? data?.meals.find((m) => m.plan_date === day);
  const shoppingOpen = data?.shopping?.shopping_items.filter((i) => !i.checked).length ?? 0;
  const others = (members ?? []).filter((m) => m.id !== p.userId);

  const tiles = [
    { label: "Aufgaben fällig", value: String(tasksDue), tone: "text-[#a5b4fc]", show: p.enabledModules.includes("tasks") },
    { label: "Einkauf offen", value: String(shoppingOpen), tone: "text-[#6ee7b7]", show: p.enabledModules.includes("shopping") },
    { label: "Abendessen", value: meal ? (meal.recipe?.title ?? meal.title ?? "geplant") : "–", tone: "text-[#fcd34d]", show: p.enabledModules.includes("meals"), wide: true },
    { label: "Frei pro Tag", value: data?.finance?.accounts.length ? formatCents(data.finance.daily_free_cents) : "–", tone: "text-[#f9a8d4]", show: !!data?.finance },
  ].filter((t) => t.show);

  return (
    <section aria-label={family ? "Euer Tag" : "Dein Tag"} className="ink flex h-full flex-col rounded-[28px] p-4 lg:p-5">
      <header className="flex items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#fda4af]">
            <span className="relative flex size-1.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-[#fb7185] opacity-70" /><span className="relative size-1.5 rounded-full bg-[#fb7185]" /></span>
            Live
          </p>
          <h2 className="text-[17px] font-semibold tracking-tight">{family ? "Euer Tag" : "Dein Tag"}</h2>
        </div>
        <div role="tablist" aria-label="Tag wählen" className="flex rounded-full bg-white/8 p-1 text-[12px] font-medium">
          {(["Heute", "Morgen"] as const).map((l, i) => (
            <button key={l} role="tab" aria-selected={tab === i} onClick={() => setTab(i as 0 | 1)}
              className={cn("rounded-full px-3 py-1 transition", tab === i ? "bg-white text-[#1b1733]" : "text-[var(--ink-muted)] hover:text-white")}>{l}</button>
          ))}
        </div>
      </header>

      {family ? (
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-[var(--ink-tile)] p-2.5">
          <div className="flex -space-x-2">
            {(members ?? []).slice(0, 4).map((m) => <Avatar key={m.id} name={m.name} color={m.color} size={32} className="ring-2 ring-[#1b1733]" />)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13.5px] font-semibold">{p.householdName ?? "Unsere Familie"}</p>
            <p className="truncate text-[11.5px] text-[var(--ink-muted)]">{members ? (others.length ? `Du & ${others.map((m) => m.name).join(", ")}` : "Bisher nur du") : "\u00a0"}</p>
          </div>
          {members && others.length === 0 && p.level >= 4 ? (
            <Link href="/einstellungen/haushalt#einladungen" className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-[#1b1733]"><UserPlus className="size-3.5" aria-hidden /> Einladen</Link>
          ) : (
            <span className="rounded-full bg-[#34d399]/15 px-2.5 py-1 text-[11px] font-semibold text-[#6ee7b7]">{(members?.length ?? 1)} dabei</span>
          )}
        </div>
      ) : (
        <p className="mt-4 flex items-center gap-2 rounded-2xl bg-[var(--ink-tile)] px-3 py-2.5 text-[12.5px] text-[var(--ink-muted)]"><Lock className="size-3.5" aria-hidden /> Mein Bereich · nur für dich sichtbar</p>
      )}
      {family && members && others.length === 0 && (
        <Link href="/einstellungen/haushalt#beitreten" className="mt-2 text-[12px] font-medium text-[#c4b5fd] hover:text-white">Selbst eingeladen worden? Code eingeben</Link>
      )}

      <div className="ink-grid mt-3 min-h-[150px] flex-1 rounded-2xl p-3">
        <p className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ink-muted)]">
          {new Date(day + "T12:00:00Z").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}
        </p>
        {!data ? <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-9 rounded-xl bg-white/5" />)}</div>
          : !events.length ? <p className="py-6 text-center text-[13px] text-[var(--ink-muted)]">Nichts geplant – freie Zeit.</p> : (
          <ul className="space-y-1.5">
            {events.slice(0, 5).map((o) => (
              <li key={o.key} className="flex items-center gap-3 rounded-xl bg-white/[0.04] px-2.5 py-2">
                <span className="w-11 shrink-0 text-[12px] font-semibold num text-[var(--ink-muted)]">{o.event.all_day ? "Ganzt." : hm(o.start, tz)}</span>
                <span className="h-6 w-[3px] shrink-0 rounded-full" style={{ background: o.event.calendar?.color ?? "var(--primary)", boxShadow: `0 0 10px ${o.event.calendar?.color ?? "transparent"}` }} />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">{o.event.title}</span>
              </li>
            ))}
            {events.length > 5 && <li className="px-2.5 text-[12px] text-[var(--ink-muted)]">+ {events.length - 5} weitere</li>}
          </ul>
        )}
      </div>

      {tiles.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {tiles.map((t) => (
            <div key={t.label} className={cn("rounded-2xl bg-[var(--ink-tile)] px-3 py-2.5", t.wide && tiles.length % 2 === 1 && "col-span-2")}>
              <p className={cn("text-[10.5px] font-semibold uppercase tracking-[0.1em]", t.tone)}>{t.label}</p>
              <p className="mt-0.5 truncate text-[17px] font-semibold num">{t.value}</p>
            </div>
          ))}
        </div>
      )}

      {p.enabledModules.includes("calendar") && (
        <Link href="/kalender?neu=termin" className="mt-3 flex h-10 items-center justify-center gap-2 rounded-full bg-white/10 text-[13px] font-semibold transition hover:bg-white hover:text-[#1b1733]">
          <CalendarPlus className="size-4" aria-hidden /> Termin eintragen
        </Link>
      )}
    </section>
  );
}
