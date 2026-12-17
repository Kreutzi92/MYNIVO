"use client";
import Link from "next/link";
import { usePendingPath } from "./use-pending-path";
import { LayoutGrid, Wallet, CalendarDays, Menu } from "lucide-react";
import { QuickActionButton } from "./quick-actions";
import { cn } from "@/lib/utils";

const left = [
  { href: "/uebersicht", label: "Übersicht", icon: LayoutGrid },
  { href: "/finanzen", label: "Finanzen", icon: Wallet },
];
const right = [
  { href: "/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/mehr", label: "Mehr", icon: Menu },
];
/** Reihenfolge der Tabs – auch für das Wischen zwischen den Hauptseiten. */
export const TAB_ORDER = [...left, ...right].map((t) => t.href);

export function BottomNav() {
  const [path, mark] = usePendingPath();
  const item = ({ href, label, icon: Icon }: (typeof left)[number]) => {
    const active = path === href || path.startsWith(href + "/");
    return (
      <Link key={href} href={href} prefetch onClick={mark(href)} aria-current={active ? "page" : undefined}
        className={cn("relative flex flex-1 flex-col items-center gap-1 pt-2.5 text-[10.5px] font-medium transition-colors", active ? "text-primary" : "text-muted")}>
        <Icon className={cn("size-[22px]", active && "neon-icon")} strokeWidth={active ? 2.2 : 1.8} aria-hidden />
        {label}
        {active && <span aria-hidden className="absolute -bottom-0.5 h-1 w-5 rounded-full bg-primary shadow-[0_0_10px_var(--primary)]" />}
      </Link>
    );
  };
  return (
    <nav aria-label="Hauptnavigation" className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),12px)] lg:hidden">
      <div className="glass-pop pointer-events-auto mx-auto flex h-16 max-w-lg items-start rounded-[26px] px-2 shadow-pop">
        {left.map(item)}
        <div className="flex flex-1 justify-center"><QuickActionButton /></div>
        {right.map(item)}
      </div>
    </nav>
  );
}
