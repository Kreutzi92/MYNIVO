import { z } from "zod";
import { dispatchNotification, pushConfig, secretMatches } from "@/lib/push/server";

/**
 * Wird von der Datenbank (pg_net-Trigger auf notifications) aufgerufen, nicht vom Browser.
 * Geschützt über ein gemeinsames Geheimnis (Vault ↔ PUSH_DISPATCH_SECRET).
 */
export async function POST(req: Request) {
  const cfg = pushConfig();
  if (!cfg) return Response.json({ error: "Push nicht eingerichtet" }, { status: 503 });
  if (!secretMatches(req.headers.get("x-push-secret"), cfg.secret)) return Response.json({ error: "Nicht erlaubt" }, { status: 401 });
  const body = z.object({ id: z.uuid() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Ungültig" }, { status: 400 });
  return Response.json(await dispatchNotification(body.data.id));
}
