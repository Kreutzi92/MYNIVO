"use client";
import { useEffect, useState, useTransition } from "react";
import { BellRing, Share, Smartphone } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { notify } from "@/components/forms/row-actions";
import { currentSubscription, disablePush, enablePush, pushSupport, registerWorker, type PushSupport } from "@/lib/push/client";
import { SettingsCard } from "../client";
import { saveNotificationPrefs, sendTestPush } from "../actions";

type Item = { key: string; label: string; text: string; adultOnly?: boolean };

const ACTIVITY: Item[] = [
  { key: "act_events", label: "Termine", text: "Neuer Termin im gemeinsamen Kalender" },
  { key: "act_tasks", label: "Aufgaben", text: "Neue gemeinsame Aufgabe – und wenn dir jemand eine gibt" },
  { key: "act_shopping", label: "Einkaufsliste", text: "Neue Artikel (gebündelt, höchstens alle 30 Minuten)" },
  { key: "act_finance", label: "Buchungen", text: "Ausgaben und Einnahmen auf gemeinsamen Konten", adultOnly: true },
  { key: "act_documents", label: "Dokumente", text: "Neues gemeinsames Dokument", adultOnly: true },
];
const REMINDERS: Item[] = [
  { key: "budget", label: "Budgets", text: "Bei 75, 90 und 100 % eines Budgets", adultOnly: true },
  { key: "tasks", label: "Fällige Aufgaben", text: "Aufgaben am Fälligkeitstag, Hausarbeiten" },
  { key: "events", label: "Termin-Erinnerungen", text: "Vor deinen Terminen" },
  { key: "household", label: "Haushalt", text: "Neue Mitglieder, Vorrat" },
  { key: "health", label: "Gesundheit", text: "Medikamenten-Erinnerungen (nur für dich)" },
  { key: "documents", label: "Fristen & Dokumente", text: "Kündigungsfristen, ablaufende Dokumente" },
  { key: "vehicles", label: "Fahrzeuge", text: "HU und Service fällig" },
];

export function NotificationSettings({ prefs, adult }: { prefs: Record<string, boolean>; adult: boolean }) {
  const all = [...ACTIVITY, ...REMINDERS];
  const [state, setState] = useState(() => Object.fromEntries(all.map((i) => [i.key, prefs[i.key] !== false])));
  const [, start] = useTransition();
  const set = (k: string, v: boolean) => {
    const next = { ...state, [k]: v };
    setState(next);
    start(async () => { if (!notify(await saveNotificationPrefs(next))) setState(state); });
  };
  const list = (items: Item[]) => (
    <ul className="divide-y divide-line">
      {items.filter((i) => adult || !i.adultOnly).map((i) => (
        <li key={i.key} className="flex items-center gap-3 py-3">
          <div className="flex-1"><p className="font-medium">{i.label}</p><p className="text-sm text-muted">{i.text}</p></div>
          <Switch checked={state[i.key]} onCheckedChange={(v) => set(i.key, v)} aria-label={i.label} />
        </li>
      ))}
    </ul>
  );
  return (
    <>
      <PushCard />
      <SettingsCard title="Wenn jemand aus der Familie etwas einträgt" description="Nie für deine eigenen Einträge und nie für Privates (🔒).">
        {list(ACTIVITY)}
      </SettingsCard>
      <SettingsCard title="Erinnerungen" description="Erscheinen in der Glocke – und als Push, wenn er auf diesem Gerät aktiv ist.">
        {list(REMINDERS)}
      </SettingsCard>
    </>
  );
}

function PushCard() {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    (async () => {
      const s = pushSupport();
      setSupport(s);
      if (s !== "ok") return;
      await registerWorker();
      const sub = await currentSubscription();
      setOn(!!sub && Notification.permission === "granted");
    })().catch(() => {});
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) { await disablePush(); setOn(false); notify({ ok: true, message: "Push auf diesem Gerät ausgeschaltet." }); return; }
      const r = await enablePush();
      if (r === "ok") { setOn(true); notify({ ok: true, message: "Push ist auf diesem Gerät aktiv." }); }
      else if (r === "denied") { setSupport(pushSupport()); notify({ ok: false, error: "Mitteilungen wurden nicht erlaubt." }); }
      else notify({ ok: false, error: "Gerät konnte nicht angemeldet werden. Bitte später erneut versuchen." });
    } finally { setBusy(false); }
  };

  return (
    <SettingsCard title="Push-Benachrichtigungen" description="Aufs Handy, auch wenn MYNIVO geschlossen ist. Gilt pro Gerät – auf jedem Handy einmal einschalten.">
      {support === null ? null : support === "ok" ? (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><BellRing className="size-5" /></span>
            <div className="flex-1"><p className="font-medium">Auf diesem Gerät</p><p className="text-sm text-muted">{on ? "Aktiv" : "Aus"}</p></div>
            <Switch checked={on} disabled={busy} onCheckedChange={toggle} aria-label="Push auf diesem Gerät" />
          </div>
          {on && <Button size="sm" variant="secondary" onClick={async () => notify(await sendTestPush())}>Test-Push senden</Button>}
        </div>
      ) : support === "ios-needs-install" ? (
        <div className="flex gap-3 rounded-2xl bg-field/70 p-3.5 text-[14px]">
          <Smartphone className="mt-0.5 size-5 shrink-0 text-primary" />
          <p>Auf dem iPhone geht Push nur in der installierten App: In Safari auf <Share className="inline size-4 align-text-bottom" aria-label="Teilen" /> tippen → <strong>„Zum Home-Bildschirm“</strong>. Dann MYNIVO vom Home-Bildschirm öffnen und hier einschalten.</p>
        </div>
      ) : support === "denied" ? (
        <p className="text-[14px] text-muted">Mitteilungen sind für MYNIVO blockiert. Erlaube sie in den Einstellungen deines Browsers bzw. unter iOS-Einstellungen → Mitteilungen → MYNIVO.</p>
      ) : support === "unconfigured" ? (
        <p className="text-[14px] text-muted">Push ist auf diesem Server noch nicht eingerichtet. Hinweise erscheinen weiterhin in der Glocke.</p>
      ) : (
        <p className="text-[14px] text-muted">Dieser Browser unterstützt keine Push-Benachrichtigungen.</p>
      )}
    </SettingsCard>
  );
}
