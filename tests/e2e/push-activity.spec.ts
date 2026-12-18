import { test, expect } from "@playwright/test";
import { createServer, type Server } from "node:https";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createECDH, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";
// eslint-disable-next-line @typescript-eslint/no-require-imports
const ece = require("http_ece") as { decrypt: (buf: Buffer, opts: Record<string, unknown>) => Buffer };

/**
 * Familienaktivität → Benachrichtigung → Web Push. Fiktive Testdaten.
 * Der „Push-Dienst“ ist ein lokaler HTTPS-Server; er entschlüsselt die Nachricht wie ein Handy.
 * Einmalig: npm run e2e:push-cert – und die App so starten, dass sie dem Testzertifikat und Host vertraut:
 *   NODE_EXTRA_CA_CERTS=tests/e2e/.push-cert/cert.pem PUSH_ENDPOINT_ALLOW=localhost:4599 npx next start
 */
const CERT_DIR = path.join(__dirname, ".push-cert");
let anna: E2EUser, ben: E2EUser, hh: string;
let server: Server;
const received: { headers: Record<string, unknown>; body: Buffer }[] = [];
const PORT = 4599;
const keys = createECDH("prime256v1"); keys.generateKeys();
const authSecret = randomBytes(16);

function psql(sql: string) {
  execFileSync("docker", ["exec", "-i", "supabase_db_mynivo", "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-q"], { input: sql });
}

test.beforeAll(async () => {
  // Versandweg lokal einrichten: DB-Trigger ruft die laufende App auf (Geheimnis aus .env.local)
  const secret = process.env.PUSH_DISPATCH_SECRET!;
  expect(secret, "PUSH_DISPATCH_SECRET in .env.local").toBeTruthy();
  psql(`delete from vault.secrets where name in ('push_dispatch_url','push_dispatch_secret');
        select vault.create_secret('http://host.docker.internal:3000/api/push/dispatch','push_dispatch_url');
        select vault.create_secret('${secret.replace(/'/g, "")}','push_dispatch_secret');`);
  expect(existsSync(path.join(CERT_DIR, "cert.pem")), "Testzertifikat fehlt: npm run e2e:push-cert").toBe(true);
  server = createServer({ key: readFileSync(path.join(CERT_DIR, "key.pem")), cert: readFileSync(path.join(CERT_DIR, "cert.pem")) }, (req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => { received.push({ headers: req.headers, body: Buffer.concat(chunks) }); res.writeHead(201); res.end(); });
  });
  await new Promise<void>((r) => server.listen(PORT, r));
  anna = await makeUser("Anna"); ben = await makeUser("Ben");
  hh = await makeHousehold(anna, ben);
});
test.afterAll(async () => {
  server?.close();
  await cleanup(anna, ben);
});

const titles = async (u: E2EUser) => ((await u.client.from("notifications").select("type, title").neq("type", "member.join").order("created_at")).data ?? []).map((n) => `${n.type}|${n.title}`);

test("Familienaktivität: andere werden informiert, gebündelt, nie man selbst, nie Privates", async () => {
  const { data: cal } = await ben.client.from("calendars").insert({ owner_id: ben.id, household_id: hh, visibility: "household", name: "Familie" }).select("id").single();
  await ben.client.from("events").insert({ calendar_id: cal!.id, owner_id: ben.id, title: "Elternabend", starts_at: "2027-01-12T17:00:00Z", ends_at: "2027-01-12T18:00:00Z" });
  await ben.client.from("tasks").insert({ owner_id: ben.id, household_id: hh, visibility: "household", title: "Müll rausbringen", assignee_id: anna.id });
  await ben.client.from("tasks").insert({ owner_id: ben.id, household_id: null, visibility: "private", title: "Geschenk für Anna" });
  const { data: list } = await ben.client.from("shopping_lists").insert({ owner_id: ben.id, household_id: hh, visibility: "household", name: "Wocheneinkauf" }).select("id").single();
  for (const name of ["Milch", "Brot", "Äpfel"]) await ben.client.from("shopping_items").insert({ list_id: list!.id, added_by: ben.id, name });
  const { data: acc } = await anna.client.from("accounts").insert({ owner_id: anna.id, household_id: hh, visibility: "household", name: "Haushaltskonto" }).select("id").single();
  await ben.client.from("transactions").insert({ owner_id: ben.id, account_id: acc!.id, kind: "expense", amount_cents: -4250, description: "Tanken" });

  await expect.poll(() => titles(anna)).toEqual([
    "activity.events|Ben hat einen Termin eingetragen",
    "task.assigned|Ben hat dir eine Aufgabe gegeben",
    "activity.shopping|Ben ergänzt „Wocheneinkauf“",
    "activity.finance|Ben hat eine Ausgabe gebucht",
  ]);
  expect(await titles(ben)).toEqual([]); // eigene Einträge lösen nichts aus

  // Abgeschaltet = keine Nachricht
  await anna.client.from("user_settings").update({ notification_prefs: { act_events: false } }).eq("user_id", anna.id);
  await ben.client.from("events").insert({ calendar_id: cal!.id, owner_id: ben.id, title: "Zahnarzt", starts_at: "2027-01-13T08:00:00Z", ends_at: "2027-01-13T09:00:00Z" });
  await anna.client.from("user_settings").update({ notification_prefs: {} }).eq("user_id", anna.id);
  expect((await titles(anna)).filter((t) => t.startsWith("activity.events"))).toHaveLength(1);
});

test("Web Push: Eintrag von Ben landet verschlüsselt auf Annas Gerät", async () => {
  const endpoint = `https://localhost:${PORT}/push/anna-${Date.now()}`;
  const { error } = await anna.client.rpc("register_push_subscription", {
    p_endpoint: endpoint, p_p256dh: keys.getPublicKey().toString("base64url"), p_auth: authSecret.toString("base64url"), p_user_agent: "E2E",
  });
  expect(error).toBeNull();
  received.length = 0;
  await ben.client.from("tasks").insert({ owner_id: ben.id, household_id: hh, visibility: "household", title: "Fenster putzen", assignee_id: anna.id });

  await expect.poll(() => received.length, { timeout: 15000 }).toBe(1);
  const msg = received[0];
  expect(String(msg.headers["content-encoding"])).toBe("aes128gcm");
  expect(String(msg.headers.authorization)).toMatch(/^vapid t=/);
  const payload = JSON.parse(ece.decrypt(msg.body, { version: "aes128gcm", privateKey: keys, authSecret: authSecret.toString("base64url") }).toString("utf8"));
  expect(payload).toMatchObject({ title: "Ben hat dir eine Aufgabe gegeben", body: "Fenster putzen", url: "/aufgaben" });

  // Abgemeldetes Gerät (410) wird automatisch entfernt
  server.removeAllListeners("request");
  server.on("request", (_req, res) => { res.writeHead(410); res.end(); });
  await ben.client.from("tasks").insert({ owner_id: ben.id, household_id: hh, visibility: "household", title: "Blumen gießen", assignee_id: anna.id });
  await expect.poll(async () => (await anna.client.from("push_subscriptions").select("id")).data?.length, { timeout: 15000 }).toBe(0);
});

test("Einstellungen: Aktivitäts-Schalter speichern", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/einstellungen/benachrichtigungen");
  await expect(a.page.getByText("Wenn jemand aus der Familie etwas einträgt")).toBeVisible();
  await expect(a.page.getByText("Push-Benachrichtigungen")).toBeVisible();
  await a.page.getByRole("switch", { name: "Einkaufsliste" }).click();
  await expect(a.page.getByText("Gespeichert.")).toBeVisible();
  const { data } = await anna.client.from("user_settings").select("notification_prefs").eq("user_id", anna.id).single();
  expect((data!.notification_prefs as Record<string, boolean>).act_shopping).toBe(false);
  await a.context.close();
});
