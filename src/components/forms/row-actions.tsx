"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { invalidateAppData } from "@/lib/data/query-client";
import { MoreHorizontal } from "lucide-react";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import type { ActionResult } from "@/lib/server/actions";

/** Ergebnis einer Server Action als Toast anzeigen. */
export function notify(r: ActionResult) {
  if (r.ok) { invalidateAppData(); if (r.message) toast.success(r.message); } else toast.error(r.error);
  return r.ok;
}

export type RowMenuItem = { icon: React.ReactNode; text: string; onSelect: () => void; danger?: boolean };

/** „…“-Menü für Zeilen und Karten. */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  return (
    <Dropdown>
      <DropdownTrigger className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-field" aria-label={label}><MoreHorizontal className="size-4" /></DropdownTrigger>
      <DropdownContent>
        {items.map((i) => <DropdownItem key={i.text} className={i.danger ? "text-danger" : undefined} onSelect={i.onSelect}>{i.icon} {i.text}</DropdownItem>)}
      </DropdownContent>
    </Dropdown>
  );
}

/** Löschen mit Rückfrage. */
export function useDelete() {
  const [, start] = useTransition();
  return (msg: string, fn: () => Promise<ActionResult>) => { if (confirm(msg)) start(async () => { notify(await fn()); }); };
}

/** Server Action im Hintergrund ausführen und Ergebnis melden. */
export function useRun() {
  const [pending, start] = useTransition();
  return [pending, (p: Promise<ActionResult> | (() => Promise<ActionResult>)) => start(async () => { notify(await (typeof p === "function" ? p() : p)); })] as const;
}
