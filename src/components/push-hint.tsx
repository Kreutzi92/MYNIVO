"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing, X } from "lucide-react";
import { currentSubscription, pushSupport } from "@/lib/push/client";

const KEY = "mynivo-push-hint-dismissed";

/** Dezenter Hinweis, solange Push auf diesem Gerät nicht aktiv ist. Einmal wegklickbar. */
export function PushHint() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem(KEY)) return; } catch { return; }
    const s = pushSupport();
    if (s === "unconfigured" || s === "unsupported" || s === "denied") return;
    (async () => {
      if (s === "ios-needs-install") return true;
      const sub = await currentSubscription();
      return !sub || Notification.permission !== "granted";
    })().then(setShow).catch(() => {});
  }, []);
  if (!show) return null;
  return (
    <div className="glass-card mb-4 flex items-center gap-3 rounded-2xl p-3.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><BellRing className="size-4.5" /></span>
      <Link href="/einstellungen/benachrichtigungen" className="flex-1 text-[14px]">
        <span className="font-medium">Push aufs Handy einschalten</span>
        <span className="block text-[12.5px] text-muted">Erfahre sofort, wenn deine Familie etwas einträgt.</span>
      </Link>
      <button type="button" aria-label="Hinweis ausblenden" className="rounded-lg p-1.5 text-muted hover:bg-field" onClick={() => { try { localStorage.setItem(KEY, "1"); } catch {} setShow(false); }}><X className="size-4" /></button>
    </div>
  );
}
