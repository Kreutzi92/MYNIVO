"use client";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { notify } from "@/components/forms/row-actions";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { SettingsCard } from "../client";
import { saveModulesAndOrder } from "../actions";

const OPTIONAL = NAV.filter((n) => n.optional);

export function ModuleSettings({ enabled: initialEnabled, order: initialOrder }: { enabled: string[]; order: string[] }) {
  const sorted = [...OPTIONAL].sort((a, b) => {
    const ia = initialOrder.indexOf(a.key), ib = initialOrder.indexOf(b.key);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  }).map((n) => n.key as string);
  const [order, setOrder] = useState(sorted);
  const [enabled, setEnabled] = useState(new Set(initialEnabled));
  const [pending, start] = useTransition();
  const dirty = order.join() !== sorted.join() || [...enabled].sort().join() !== [...initialEnabled].sort().join();

  const move = (i: number, d: -1 | 1) => setOrder((o) => {
    const j = i + d; if (j < 0 || j >= o.length) return o;
    const n = [...o]; [n[i], n[j]] = [n[j], n[i]]; return n;
  });
  const toggle = (k: string, on: boolean) => setEnabled((s) => { const n = new Set(s); if (on) n.add(k); else n.delete(k); return n; });

  return (
    <SettingsCard title="Module & Navigation" description="Blende aus, was du nicht brauchst, und sortiere die Navigation. Daten ausgeblendeter Module bleiben erhalten.">
      <ul className="divide-y divide-line">
        {order.map((k, i) => {
          const n = OPTIONAL.find((x) => x.key === k)!;
          const on = enabled.has(k);
          return (
            <li key={k} className="flex items-center gap-3 py-2.5">
              <n.icon className={cn("size-5", on ? "text-primary" : "text-muted")} />
              <span className={cn("flex-1 font-medium", !on && "text-muted")}>{n.label}</span>
              <Button size="iconSm" variant="ghost" aria-label={`${n.label} nach oben`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
              <Button size="iconSm" variant="ghost" aria-label={`${n.label} nach unten`} disabled={i === order.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              <Switch checked={on} onCheckedChange={(v) => toggle(k, v)} aria-label={`${n.label} anzeigen`} />
            </li>
          );
        })}
      </ul>
      <Button className="mt-4" disabled={!dirty || pending} onClick={() => start(async () => { notify(await saveModulesAndOrder([...enabled], order)); })}>Speichern</Button>
    </SettingsCard>
  );
}
