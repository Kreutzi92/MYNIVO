"use client";
import { useOptimistic, useTransition } from "react";
import Link from "next/link";
import {
  Bell, BellOff, CalendarDays, Car, CheckCheck, CheckSquare, FileText, HeartPulse, Package, Settings, Trash2, Users, Wallet,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { notify } from "@/components/forms/row-actions";
import { cn } from "@/lib/utils";
import { deleteNotification, deleteRead, markAllRead, markRead } from "./actions";

type Item = { id: string; type: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string };

const ICON: Record<string, LucideIcon> = {
  budget: Wallet, task: CheckSquare, chore: CheckSquare, event: CalendarDays, document: FileText,
  vehicle: Car, inventory: Package, medication: HeartPulse, health: HeartPulse, household: Users, member: Users,
};

const rel = new Intl.RelativeTimeFormat("de-DE", { numeric: "auto" });
function ago(iso: string, now: number) {
  const s = (new Date(iso).getTime() - now) / 1000;
  const a = Math.abs(s);
  if (a < 60) return "gerade eben";
  if (a < 3600) return rel.format(Math.round(s / 60), "minute");
  if (a < 86400) return rel.format(Math.round(s / 3600), "hour");
  if (a < 86400 * 7) return rel.format(Math.round(s / 86400), "day");
  return new Date(iso).toLocaleDateString("de-DE");
}

const nowMs = () => Date.now();

type Op = { kind: "read" | "delete"; id: string } | { kind: "readAll" } | { kind: "deleteRead" };

export function NotificationList({ items }: { items: Item[] }) {
  const [list, apply] = useOptimistic(items, (cur: Item[], op: Op) => {
    const now = new Date().toISOString();
    switch (op.kind) {
      case "read": return cur.map((i) => (i.id === op.id ? { ...i, read_at: i.read_at ?? now } : i));
      case "delete": return cur.filter((i) => i.id !== op.id);
      case "readAll": return cur.map((i) => ({ ...i, read_at: i.read_at ?? now }));
      case "deleteRead": return cur.filter((i) => !i.read_at);
    }
  });
  const [, start] = useTransition();
  const run = (op: Op, fn: () => Promise<Parameters<typeof notify>[0]>) => start(async () => { apply(op); notify(await fn()); });
  const unread = list.filter((i) => !i.read_at).length;
  const now = nowMs();

  if (!list.length) {
    return (
      <Card>
        <EmptyState icon={BellOff} title="Alles erledigt" text="Hier erscheinen Erinnerungen zu Aufgaben, Terminen, Fristen und Budgets."
          action={<Button asChild variant="secondary" size="sm"><Link href="/einstellungen/benachrichtigungen"><Settings /> Einstellungen</Link></Button>} />
      </Card>
    );
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex-1 text-sm text-muted">{unread ? `${unread} ungelesen` : "Keine ungelesenen"}</span>
        <Button size="sm" variant="secondary" disabled={!unread} onClick={() => run({ kind: "readAll" }, markAllRead)}><CheckCheck /> Alle gelesen</Button>
        <Button size="sm" variant="ghost" disabled={unread === list.length} onClick={() => run({ kind: "deleteRead" }, deleteRead)}><Trash2 /> Gelesene löschen</Button>
        <Button size="iconSm" variant="ghost" asChild aria-label="Benachrichtigungs-Einstellungen"><Link href="/einstellungen/benachrichtigungen"><Settings /></Link></Button>
      </div>
      <Card className="divide-y divide-line overflow-hidden p-0">
        {list.map((n) => {
          const Icon = ICON[n.type.split(".")[0]] ?? Bell;
          const inner = (
            <>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", n.read_at ? "bg-field text-muted" : "bg-primary-soft text-primary")}><Icon className="size-4" /></span>
              <span className="min-w-0 flex-1">
                <span className={cn("block truncate", !n.read_at && "font-semibold")}>{n.title}</span>
                {n.body && <span className="block truncate text-sm text-muted">{n.body}</span>}
                <span className="block text-xs text-muted" suppressHydrationWarning>{ago(n.created_at, now)}</span>
              </span>
            </>
          );
          return (
            <div key={n.id} className={cn("group flex items-center gap-3 px-4 py-3", !n.read_at && "bg-primary-soft/30")}>
              {n.link
                ? <Link href={n.link} className="flex min-w-0 flex-1 items-center gap-3" onClick={() => !n.read_at && run({ kind: "read", id: n.id }, () => markRead(n.id))}>{inner}</Link>
                : <div className="flex min-w-0 flex-1 items-center gap-3">{inner}</div>}
              {!n.read_at && <Button size="iconSm" variant="ghost" aria-label="Als gelesen markieren" onClick={() => run({ kind: "read", id: n.id }, () => markRead(n.id))}><CheckCheck /></Button>}
              <Button size="iconSm" variant="ghost" aria-label="Löschen" onClick={() => run({ kind: "delete", id: n.id }, () => deleteNotification(n.id))}><Trash2 /></Button>
            </div>
          );
        })}
      </Card>
    </>
  );
}
