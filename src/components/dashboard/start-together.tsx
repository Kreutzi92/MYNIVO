"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { CalendarPlus, Check, ChevronRight, PiggyBank, ShoppingCart, UserPlus, Wallet, X } from "lucide-react";
import { useHouseholdMembers, useHouseholdStart } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { cn } from "@/lib/utils";

const storeKey = (hh: string) => `mynivo-start-hidden:${hh}`;

/** „Startet zusammen“: die ersten gemeinsamen Schritte, hakt sich selbst ab und verschwindet, wenn alles erledigt ist. */
export function StartTogether() {
  const p = useDataParams();
  const hh = p.householdId;
  const members = useHouseholdMembers();
  const start = useHouseholdStart();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage erst nach Hydration lesen
    setHidden(!!hh && localStorage.getItem(storeKey(hh)) === "1");
  }, [hh]);
  if (!hh || hidden || !members.data || !start.data) return null;

  const s = start.data;
  const has = (m: string) => p.enabledModules.includes(m);
  const steps = [
    { key: "invite", show: p.level >= 4, done: members.data.length > 1, icon: UserPlus, title: "Partner oder Familie einladen", text: "Per Link oder Code – in einer Minute erledigt.", href: "/einstellungen/haushalt#einladungen" },
    { key: "shop", show: has("shopping"), done: s.items > 0, icon: ShoppingCart, title: "Ersten Artikel auf die Einkaufsliste", text: "Alle sehen Änderungen sofort – auch im Laden.", href: "/einkaufen?neu=artikel" },
    { key: "event", show: has("calendar"), done: s.events > 0, icon: CalendarPlus, title: "Ersten gemeinsamen Termin eintragen", text: "Zum Beispiel den nächsten Familienabend.", href: "/kalender?neu=termin" },
    { key: "account", show: has("finance"), done: s.accounts > 0, icon: Wallet, title: "Gemeinsames Konto anlegen", text: "Haushaltskasse oder Gemeinschaftskonto.", href: "/finanzen/konten?neu=konto" },
    { key: "budget", show: has("finance"), done: s.budgets > 0, icon: PiggyBank, title: "Haushaltsbudget festlegen", text: "Zum Beispiel 600 € im Monat für Lebensmittel.", href: "/finanzen/budgets?neu=budget" },
  ].filter((x) => x.show);
  const doneCount = steps.filter((x) => x.done).length;
  if (!steps.length || doneCount === steps.length) return null;
  const next = steps.find((x) => !x.done)?.key;
  const pct = Math.round((doneCount / steps.length) * 100);
  const hide = () => { localStorage.setItem(storeKey(hh), "1"); setHidden(true); };

  return (
    <section aria-label="Startet zusammen" className="glass-card relative mb-5 overflow-hidden rounded-[var(--radius-card)] p-4 lg:p-5">
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-16 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,var(--accent-2)_30%,transparent),transparent_70%)]" />
      <header className="relative flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-tight">Startet zusammen</h2>
          <p className="mt-0.5 text-[13px] text-muted">{doneCount} von {steps.length} erledigt – danach habt ihr alles im Blick.</p>
        </div>
        <button onClick={hide} aria-label="Startet zusammen ausblenden" className="grid size-8 shrink-0 place-items-center rounded-full bg-field text-muted hover:text-fg active:scale-90">
          <X className="size-4" />
        </button>
      </header>
      <div className="relative mt-3 h-1.5 overflow-hidden rounded-full bg-field" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Fortschritt">
        <motion.div className="h-full rounded-full bg-[linear-gradient(90deg,var(--primary),var(--accent-2))] shadow-[0_0_10px_var(--primary)]"
          initial={false} animate={{ width: `${pct}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} />
      </div>
      <ol className="relative mt-3 space-y-1.5">
        {steps.map((st) => (
          <li key={st.key}>
            {st.done ? (
              <div className="flex items-center gap-3 rounded-2xl px-2 py-2 text-muted">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-success-soft text-success"><Check className="size-4" aria-hidden /></span>
                <span className="text-[14px] line-through decoration-muted/50">{st.title}</span>
                <span className="sr-only">erledigt</span>
              </div>
            ) : (
              <Link href={st.href} className={cn("flex items-center gap-3 rounded-2xl px-2 py-2 transition active:scale-[0.98]", st.key === next ? "bg-primary-soft" : "hover:bg-field")}>
                <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", st.key === next ? "bg-primary text-primary-fg shadow-[var(--glow)]" : "bg-field text-muted")}>
                  <st.icon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium">{st.title}</span>
                  <span className="block truncate text-[12.5px] text-muted">{st.text}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
