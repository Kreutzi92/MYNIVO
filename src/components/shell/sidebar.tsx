"use client";
import Link from "next/link";
import { usePendingPath } from "./use-pending-path";
import { useEffect, useState } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Logo, LogoMark } from "@/components/brand/logo";
import { NAV, type ModuleKey } from "@/lib/nav";
import { cn } from "@/lib/utils";

export function Sidebar({ items }: { items: ModuleKey[] }) {
  const [path, mark] = usePendingPath();
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- einmaliges Lesen der lokalen Präferenz
    setCollapsed(localStorage.getItem("mynivo-sidebar") === "1");
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("mynivo-sidebar", c ? "0" : "1");
      return !c;
    });
  };
  const nav = items.map((k) => NAV.find((n) => n.key === k)!).filter(Boolean);
  return (
    <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[var(--card-edge)] glass px-3 py-4 transition-[width] duration-200 lg:flex", collapsed ? "w-[72px]" : "w-[248px]")}>
      <div className={cn("mb-6 flex items-center px-2", collapsed ? "justify-center" : "justify-between")}>
        <Link href="/uebersicht" aria-label="MYNIVO Übersicht">{collapsed ? <LogoMark /> : <Logo />}</Link>
      </div>
      <nav aria-label="Hauptnavigation" className="flex-1 space-y-0.5 overflow-y-auto">
        {nav.map(({ key, href, label, icon: Icon }) => {
          const active = path === href || path.startsWith(href + "/");
          return (
            <Link key={key} href={href} onClick={mark(href)} title={collapsed ? label : undefined} aria-current={active ? "page" : undefined}
              className={cn("group flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-medium transition-colors",
                active ? "bg-primary-soft text-primary neon-text" : "text-muted hover:bg-field hover:text-fg",
                collapsed && "justify-center px-0")}>
              <Icon className={cn("size-[18px] shrink-0", active && "neon-icon")} aria-hidden />
              {!collapsed && <span className="truncate">{label}</span>}
            </Link>
          );
        })}
      </nav>
      <button onClick={toggle} className={cn("mt-2 flex h-10 items-center gap-3 rounded-xl px-3 text-[13px] text-muted hover:bg-field hover:text-fg", collapsed && "justify-center px-0")}
        aria-label={collapsed ? "Seitenleiste ausklappen" : "Seitenleiste einklappen"}>
        {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <><PanelLeftClose className="size-[18px]" /> Einklappen</>}
      </button>
    </aside>
  );
}
