"use client";
import Link from "next/link";
import { usePendingPath } from "./use-pending-path";
import { cn } from "@/lib/utils";

/** Horizontale Unternavigation (Tabs als Links), auf Mobilgeräten scrollbar. */
export function SubNav({ tabs, label, exact = true }: { tabs: { href: string; label: string }[]; label: string; exact?: boolean }) {
  const [path, mark] = usePendingPath();
  const root = tabs[0]?.href;
  return (
    <nav aria-label={label} className="-mx-4 mb-6 overflow-x-auto px-4 [scrollbar-width:none] lg:mx-0 lg:px-0">
      <div className="flex w-max gap-1 rounded-xl bg-field p-1">
        {tabs.map((t) => {
          const active = path === t.href || (!exact && t.href !== root && path.startsWith(t.href + "/")) || (!exact && t.href === root && !tabs.some((o) => o.href !== root && path.startsWith(o.href)) && path.startsWith(root));
          return (
            <Link key={t.href} href={t.href} onClick={mark(t.href)} aria-current={active ? "page" : undefined}
              className={cn("whitespace-nowrap rounded-[10px] px-3 py-1.5 text-[13px] font-medium transition",
                active ? "bg-card text-fg shadow-soft" : "text-muted hover:text-fg")}>
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
