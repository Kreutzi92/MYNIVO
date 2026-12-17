"use client";
import Link from "next/link";
import { ArrowUpRight, CalendarPlus, ListPlus, ShoppingCart, StickyNote, UserPlus, Lock } from "lucide-react";
import { useHouseholdMembers } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { Avatar } from "@/components/shell/avatar";
import { cn } from "@/lib/utils";
import { Greeting } from "./greeting";

const CHIPS = [
  { label: "Ausgabe", href: "/finanzen?neu=ausgabe", icon: ArrowUpRight, tone: "text-danger bg-danger-soft" },
  { label: "Einkauf", href: "/einkaufen?neu=artikel", icon: ShoppingCart, tone: "text-success bg-success-soft" },
  { label: "Termin", href: "/kalender?neu=termin", icon: CalendarPlus, tone: "text-info bg-info-soft" },
  { label: "Aufgabe", href: "/aufgaben?neu=aufgabe", icon: ListPlus, tone: "text-primary bg-primary-soft" },
  { label: "Notiz", href: "/notizen?neu=notiz", icon: StickyNote, tone: "text-warning bg-warning-soft" },
] as const;

const joinNames = (n: string[]) => (n.length <= 1 ? n[0] ?? "" : `${n.slice(0, -1).join(", ")} & ${n[n.length - 1]}`);

/** Kopf der Übersicht: Begrüßung, wer dazugehört, und die häufigsten Aktionen mit einem Tipp. */
export function DashboardHero({ scope }: { scope: "me" | "family" }) {
  const p = useDataParams();
  const { data: members } = useHouseholdMembers();
  const family = scope === "family";
  const others = (members ?? []).filter((m) => m.id !== p.userId);
  const chips = CHIPS.filter((c) => p.enabledModules.includes({ Ausgabe: "finance", Einkauf: "shopping", Termin: "calendar", Aufgabe: "tasks", Notiz: "notes" }[c.label]));

  return (
    <section className="mb-5 space-y-4">
      <div className="glass-card relative overflow-hidden rounded-[28px] p-5 lg:p-6">
        <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--primary)_35%,transparent),transparent_70%)]" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-10 size-48 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--accent-2)_25%,transparent),transparent_70%)]" />
        <div className="relative">
          <Greeting name={p.firstName} timeZone={p.timezone} />
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {family ? (
              <>
                <div className="flex -space-x-2.5">
                  {(members ?? []).slice(0, 5).map((m) => (
                    <Avatar key={m.id} name={m.name} color={m.color} size={36} className="ring-2 ring-[var(--bg)]" />
                  ))}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold">{p.householdName ?? "Unsere Familie"}</p>
                  <p className="truncate text-[12.5px] text-muted">
                    {members ? (others.length ? `Du, ${joinNames(others.map((m) => m.name))}` : "Bisher nur du") : "\u00a0"}
                  </p>
                  {members && others.length === 0 && (
                    <Link href="/einstellungen/haushalt#beitreten" className="text-[12.5px] font-medium text-primary">Selbst eingeladen worden? Code eingeben</Link>
                  )}
                </div>
                {members && others.length === 0 && p.level >= 4 && (
                  <Link href="/einstellungen/haushalt#einladungen"
                    className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-[13px] font-medium text-primary-fg shadow-[var(--glow)] active:scale-95">
                    <UserPlus className="size-4" aria-hidden /> Einladen
                  </Link>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full bg-field px-3 py-1.5 text-[12.5px] text-muted">
                <Lock className="size-3.5" aria-hidden /> Mein Bereich · nur für dich sichtbar
              </span>
            )}
          </div>
        </div>
      </div>

      {chips.length > 0 && (
        <nav aria-label="Schnellaktionen" className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:px-0">
          {chips.map((c) => (
            <Link key={c.href} href={c.href}
              className="glass-card flex shrink-0 items-center gap-2.5 rounded-2xl py-2 pl-2 pr-4 text-[13.5px] font-medium transition active:scale-95">
              <span className={cn("grid size-9 place-items-center rounded-xl", c.tone)}><c.icon className="size-[18px]" aria-hidden /></span>
              {c.label}
            </Link>
          ))}
        </nav>
      )}
    </section>
  );
}
