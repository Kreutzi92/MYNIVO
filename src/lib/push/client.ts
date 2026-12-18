"use client";
import { createClient } from "@/lib/supabase/client";

export const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushSupport = "ok" | "unconfigured" | "unsupported" | "ios-needs-install" | "denied";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (!VAPID_PUBLIC_KEY) return "unconfigured";
  // iPhone/iPad: Web Push nur in der zum Home-Bildschirm hinzugefügten App (iOS 16.4+)
  if (isIOS() && !isStandalone()) return "ios-needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ok";
}

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export async function registerWorker() {
  if (!("serviceWorker" in navigator)) return null;
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

async function save(sub: PushSubscription) {
  const j = sub.toJSON();
  const { error } = await createClient().rpc("register_push_subscription", {
    p_endpoint: sub.endpoint, p_p256dh: j.keys!.p256dh, p_auth: j.keys!.auth, p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error(error.message);
}

export async function currentSubscription() {
  const reg = await navigator.serviceWorker?.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Fragt nach Erlaubnis (nur nach Tippen aufrufen!) und meldet dieses Gerät an. */
export async function enablePush(): Promise<"ok" | "denied" | "error"> {
  const perm = await Notification.requestPermission();
  if (perm !== "granted") return "denied";
  const reg = (await registerWorker())!;
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  try { await save(sub); return "ok"; } catch { return "error"; }
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await createClient().from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

/** Beim App-Start: Worker registrieren und ein bestehendes Abo dem angemeldeten Nutzer zuordnen. */
export async function syncPush() {
  if (pushSupport() !== "ok" || Notification.permission !== "granted") return;
  await registerWorker();
  const sub = await currentSubscription();
  if (sub) await save(sub).catch(() => {});
}
