import "server-only";
import webpush from "web-push";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/** Push ist nur aktiv, wenn alle drei Schlüssel gesetzt sind – sonst bleibt es bei der Glocke. */
export function pushConfig() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || process.env.NEXT_PUBLIC_SITE_URL;
  const secret = process.env.PUSH_DISPATCH_SECRET;
  if (!publicKey || !privateKey || !subject || !secret) return null;
  return { publicKey, privateKey, subject, secret };
}

export function secretMatches(given: string | null, expected: string) {
  if (!given) return false;
  const a = Buffer.from(given), b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Nur echte Push-Dienste anfunken – sonst könnte jemand beliebige Adressen als „Gerät“ eintragen (SSRF). */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/,
  /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
export function allowedEndpoint(endpoint: string, extra = process.env.PUSH_ENDPOINT_ALLOW) {
  let u: URL;
  try { u = new URL(endpoint); } catch { return false; }
  if (u.protocol !== "https:") return false;
  if (extra && extra.split(",").map((x) => x.trim()).filter(Boolean).includes(u.host)) return true;
  return PUSH_HOSTS.some((re) => re.test(u.hostname));
}

export type PushResult = { sent: number; removed: number; failed: number; skipped?: string };

/** Schickt eine gespeicherte Benachrichtigung an alle Geräte der Empfängerin. */
export async function dispatchNotification(id: string): Promise<PushResult> {
  const cfg = pushConfig();
  if (!cfg) return { sent: 0, removed: 0, failed: 0, skipped: "not-configured" };
  webpush.setVapidDetails(cfg.subject, cfg.publicKey, cfg.privateKey);
  const db = createAdminClient();
  const { data: n } = await db.from("notifications").select("id, user_id, type, title, body, link, dedupe_key, read_at, created_at").eq("id", id).maybeSingle();
  if (!n) return { sent: 0, removed: 0, failed: 0, skipped: "not-found" };
  // Alte oder schon gelesene Hinweise nicht nachträglich pushen (z. B. nach Wiederholungsversuchen)
  if (n.read_at || Date.now() - new Date(n.created_at).getTime() > 6 * 3600e3) return { sent: 0, removed: 0, failed: 0, skipped: "stale" };
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth, failures").eq("user_id", n.user_id);
  const payload = JSON.stringify({ title: n.title, body: n.body ?? "", url: n.link ?? "/benachrichtigungen", tag: n.dedupe_key ?? n.id });
  const res: PushResult = { sent: 0, removed: 0, failed: 0 };
  await Promise.all((subs ?? []).map(async (s) => {
    if (!allowedEndpoint(s.endpoint)) {
      res.removed++;
      await db.from("push_subscriptions").delete().eq("id", s.id);
      return;
    }
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: "normal", timeout: 8000 });
      res.sent++;
      await db.from("push_subscriptions").update({ last_success_at: new Date().toISOString(), failures: 0 }).eq("id", s.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // 404/410: Gerät hat das Abo beendet (App gelöscht, Rechte entzogen) → aufräumen
      if (status === 404 || status === 410 || s.failures >= 9) {
        res.removed++;
        await db.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        res.failed++;
        await db.from("push_subscriptions").update({ failures: s.failures + 1 }).eq("id", s.id);
      }
    }
  }));
  return res;
}
