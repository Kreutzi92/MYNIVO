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

export function BottomNav() {
  const [path, mark] = usePendingPath();
  const item = ({ href, label, icon: Icon }: (typeof left)[number]) => {
    const active = path === href || path.startsWith(href + "/");
    return (
      <Link key={href} href={href} prefetch onClick={mark(href)} aria-current={active ? "page" : undefined}
        className={cn("flex flex-1 flex-col items-center gap-1 pt-2 text-[10.5px] font-medium", active ? "text-primary" : "text-muted")}>
        <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} aria-hidden />
        {label}
      </Link>
    );
  };
  return (
    <nav aria-label="Hauptnavigation" className="glass fixed inset-x-0 bottom-0 z-40 border-t border-line/70 pb-safe lg:hidden">
      <div className="mx-auto flex h-16 max-w-lg items-start px-2">
        {left.map(item)}
        <div className="flex flex-1 justify-center"><QuickActionButton /></div>
        {right.map(item)}
      </div>
    </nav>
  );
}
