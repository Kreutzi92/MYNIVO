import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import type { Browser } from "@playwright/test";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url ?? "")) throw new Error("E2E-Tests laufen nur gegen die lokale Supabase.");

export const admin = () => createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

export type E2EUser = { id: string; email: string; password: string; name: string; client: SupabaseClient };

/** Bestätigter Testnutzer mit abgeschlossenem Onboarding (fiktive Daten). */
export async function makeUser(name: string): Promise<E2EUser> {
  const email = `e2e-${name.toLowerCase()}-${randomUUID().slice(0, 8)}@mynivo.test`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: name } });
  if (error) throw error;
  const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password });
  await client.from("profiles").update({ first_name: name }).eq("id", data.user.id);
  await client.from("user_settings").update({ onboarding_completed_at: new Date().toISOString() }).eq("user_id", data.user.id);
  return { id: data.user.id, email, password, name, client };
}

/** A gründet einen Haushalt, B tritt per Code bei. */
export async function makeHousehold(a: E2EUser, b?: E2EUser) {
  const { data: hh, error } = await a.client.rpc("create_household", { p_name: `Familie ${a.name}`, p_type: "family" });
  if (error) throw error;
  await a.client.from("user_settings").update({ active_household_id: hh }).eq("user_id", a.id);
  if (b) {
    const { data: inv } = await a.client.rpc("create_invitation", { p_household: hh, p_role: "adult" });
    const { error: e2 } = await b.client.rpc("accept_invitation", { p_code: inv![0].code });
    if (e2) throw e2;
    await b.client.from("user_settings").update({ active_household_id: hh }).eq("user_id", b.id);
  }
  return hh as string;
}

export async function newSession(browser: Browser, u: E2EUser, scope: "me" | "family" = "me") {
  const context = await browser.newContext({ locale: "de-DE", timezoneId: "Europe/Berlin" });
  await context.addCookies([{ name: "mynivo-scope", value: scope, url: "http://localhost:3000" }]);
  const page = await context.newPage();
  await page.goto("/anmelden");
  await page.fill("#email", u.email);
  await page.fill("#password", u.password);
  await page.click("button[type=submit]");
  await page.waitForURL(/uebersicht/);
  return { context, page };
}

export async function cleanup(...users: (E2EUser | undefined)[]) {
  for (const u of users) if (u) await admin().auth.admin.deleteUser(u.id);
}
