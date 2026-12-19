"use client";
import Link from "next/link";
import { useState } from "react";
import { Search, Settings } from "lucide-react";
import { usePendingPath } from "./use-pending-path";
import { LogoMark } from "@/components/brand/logo";
import { NAV, type ModuleKey } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Schwebende, dunkle Icon-Leiste (Desktop). Beschriftung erscheint beim Zeigen/Fokussieren. */
export function Sidebar({ items }: { items: ModuleKey[] }) {
  const [path, mark] = usePendingPath();
  const [tip, setTip] = useState<{ label: string; top: number; left: number } | null>(null);
  const show = (label: string) => (e: React.SyntheticEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2, left: r.right + 14 });
  };
  const nav = items.filter((k) => k !== "settings").map((k) => NAV.find((n) => n.key === k)!).filter(Boolean);
  const bottom = [
    { key: "search", href: "/suche", label: "Suche", icon: Search },
    { key: "settings", href: "/einstellungen", label: "Einstellungen", icon: Settings },
  ];
  const item = ({ key, href, label, icon: Icon }: { key: string; href: string; label: string; icon: typeof Search }) => {
    const active = path === href || path.startsWith(href + "/");
    return (
      <Link key={key} href={href} onClick={mark(href)} aria-label={label} aria-current={active ? "page" : undefined}
        onMouseEnter={show(label)} onFocus={show(label)} onMouseLeave={() => setTip(null)} onBlur={() => setTip(null)}
        className={cn("group relative grid size-11 shrink-0 place-items-center rounded-full transition",
          active ? "bg-white text-[#1b1733] shadow-[0_8px_24px_-8px_color-mix(in_oklab,var(--primary)_80%,transparent)]" : "text-[var(--ink-muted)] hover:bg-white/10 hover:text-white")}>
        <Icon className={cn("size-[19px]", active && "text-primary")} aria-hidden />
      </Link>
    );
  };
  return (
    <aside className="sticky top-0 z-40 hidden h-dvh shrink-0 p-3 pr-0 lg:block">
      <div className="ink flex h-full w-[68px] flex-col items-center rounded-[30px] py-4">
        <Link href="/uebersicht" aria-label="MYNIVO Übersicht" className="mb-5 rounded-2xl transition hover:scale-105">
          <LogoMark className="size-10" title="" />
        </Link>
        <nav aria-label="Hauptnavigation" className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto py-1 [scrollbar-width:none]">
          {nav.map(item)}
        </nav>
        <div className="mt-3 flex flex-col items-center gap-1.5 border-t border-[var(--ink-line)] pt-3">
          {bottom.map(item)}
        </div>
      </div>
      {tip && (
        <span role="tooltip" style={{ top: tip.top, left: tip.left }}
          className="pointer-events-none fixed z-[60] -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#1b1733] px-2.5 py-1.5 text-[12.5px] font-medium text-white shadow-lg [animation:fadeIn_.12s_ease-out]">
          {tip.label}
        </span>
      )}
    </aside>
  );
}
