"use client";
import { useState, useTransition } from "react";
import { Switch } from "@/components/ui/switch";
import { notify } from "@/components/forms/row-actions";
import { SettingsCard } from "../client";
import { saveNotificationPrefs } from "../actions";

const ITEMS = [
  { key: "budget", label: "Budgets", text: "Bei 75, 90 und 100 % eines Budgets" },
  { key: "tasks", label: "Aufgaben", text: "Fällige und dir zugewiesene Aufgaben" },
  { key: "events", label: "Termine", text: "Erinnerungen an Termine" },
  { key: "household", label: "Haushalt", text: "Neue Mitglieder, Einkaufslisten, Hausarbeiten" },
  { key: "health", label: "Gesundheit", text: "Medikamenten-Erinnerungen (nur für dich)" },
  { key: "documents", label: "Dokumente", text: "Ablaufende Dokumente und Fristen" },
  { key: "vehicles", label: "Fahrzeuge", text: "HU und Service fällig" },
];

export function NotificationSettings({ prefs }: { prefs: Record<string, boolean> }) {
  const [state, setState] = useState(() => Object.fromEntries(ITEMS.map((i) => [i.key, prefs[i.key] !== false])));
  const [, start] = useTransition();
  const set = (k: string, v: boolean) => {
    const next = { ...state, [k]: v };
    setState(next);
    start(async () => { if (!notify(await saveNotificationPrefs(next))) setState(state); });
  };
  return (
    <SettingsCard title="Benachrichtigungen in MYNIVO" description="Steuert, welche Hinweise im Glockensymbol erscheinen. Push und E-Mail sind in dieser Version noch nicht aktiv.">
      <ul className="divide-y divide-line">
        {ITEMS.map((i) => (
          <li key={i.key} className="flex items-center gap-3 py-3">
            <div className="flex-1"><p className="font-medium">{i.label}</p><p className="text-sm text-muted">{i.text}</p></div>
            <Switch checked={state[i.key]} onCheckedChange={(v) => set(i.key, v)} aria-label={i.label} />
          </li>
        ))}
      </ul>
    </SettingsCard>
  );
}
