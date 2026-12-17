// Lokaler Smoke-Test der Finanzseiten – NUR gegen die lokale Supabase, mit fiktiven Daten.
// Aufruf: node --env-file=.env.local scripts/e2e-finance-smoke.mjs  (Dev-Server auf :3000 und `supabase start` vorausgesetzt)
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321";
// Schlüssel nie im Code: aus .env.local bzw. `npx supabase status` (Aufruf mit `node --env-file=.env.local …`)
const SECRET = process.env.SUPABASE_SECRET_KEY;
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!SECRET || !PUBLISHABLE) throw new Error("SUPABASE_SECRET_KEY und NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY fehlen (node --env-file=.env.local …).");
const APP = process.env.APP_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR ?? "./test-results/shots/";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(URL)) throw new Error("Smoke-Test läuft nur gegen eine lokale Supabase.");

const admin = createClient(URL, SECRET, { auth: { persistSession: false } });
const email = `fin-${Date.now()}@mynivo.test`, password = "Demo-Passwort-123";
const { data: u } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: "Lena" } });
const uid = u.user.id;
const c = createClient(URL, PUBLISHABLE, { auth: { persistSession: false } });
await c.auth.signInWithPassword({ email, password });
const chk = (r, l) => { if (r.error) throw new Error(l + ": " + r.error.message); return r.data; };

const hh = chk(await c.rpc("create_household", { p_name: "Familie Test", p_type: "family", p_finance_model: "split_50_50" }), "hh");
chk(await c.from("user_settings").update({ onboarding_completed_at: new Date().toISOString(), active_household_id: hh }).eq("user_id", uid), "settings");
const acc = chk(await c.from("accounts").insert({ owner_id: uid, name: "Girokonto", type: "checking", opening_balance_cents: 150000, opening_date: "2026-11-01" }).select("id").single(), "acc").id;
const hacc = chk(await c.from("accounts").insert({ owner_id: uid, household_id: hh, visibility: "household", name: "Haushaltskasse", type: "checking", opening_balance_cents: 50000, opening_date: "2026-11-01" }).select("id").single(), "hacc").id;
chk(await c.from("recurring_transactions").insert([
  { owner_id: uid, account_id: acc, name: "Handyvertrag", kind: "expense", amount_cents: -2999, obligation_type: "mobile", frequency: "monthly", interval_count: 1, start_date: "2026-11-25" },
  { owner_id: uid, account_id: acc, name: "Gehalt", kind: "income", amount_cents: 280000, obligation_type: "salary", frequency: "monthly", interval_count: 1, start_date: "2026-11-28" },
  { owner_id: uid, account_id: acc, name: "Kfz-Versicherung", kind: "expense", amount_cents: -48000, obligation_type: "insurance", frequency: "yearly", interval_count: 1, start_date: "2027-01-15" },
  { owner_id: uid, account_id: hacc, name: "Miete", kind: "expense", amount_cents: -95000, obligation_type: "rent", frequency: "monthly", interval_count: 1, start_date: "2026-12-30" },
]), "rec");
chk(await c.from("budgets").insert({ owner_id: uid, name: "Freizeit", period: "monthly", amount_cents: 20000 }), "budget");
chk(await c.from("expected_income").insert({ owner_id: uid, title: "Steuererstattung", income_type: "tax_refund", amount_cents: 64000, expected_on: "2027-01-20", status: "confirmed" }), "exp");
chk(await c.from("debts").insert({ owner_id: uid, creditor: "Autokredit", original_cents: 1200000, interest_rate: 4.9, monthly_rate_cents: 25000, start_date: "2026-01-01" }), "debt");
chk(await c.from("savings_goals").insert({ owner_id: uid, name: "Urlaub", target_cents: 200000, saved_cents: 30000, reserved_cents: 20000, target_date: "2027-07-01" }), "sav");
chk(await c.from("transactions").insert({ owner_id: uid, account_id: acc, kind: "expense", amount_cents: -17500, booked_on: "2026-12-10", description: "Konzertkarten" }), "tx");

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const shot = (n) => p.screenshot({ path: SHOTS + n + ".png", fullPage: true });

await p.goto(APP + "/anmelden");
await p.fill("#email", email); await p.fill("#password", password);
await p.click("button[type=submit]");
await p.waitForURL(/uebersicht/, { timeout: 30000 });
for (const path of ["", "/fixkosten", "/budgets", "/erwartet", "/prognose", "/schulden", "/sparziele", "/konten", "/buchungen"]) {
  const r = await p.goto(APP + "/finanzen" + path);
  await p.waitForTimeout(700);
  console.log(path || "/", r.status());
  await shot("fin" + (path.replace("/", "-") || "-overview"));
}
// Fixkosten: Teilzahlung
await p.goto(APP + "/finanzen/fixkosten");
await p.locator("button:has-text('Bezahlt')").first().click();
await p.fill("#pay-amt", "10,00");
await p.click("button:has-text('Zahlung buchen')");
await p.waitForTimeout(1500);
await shot("fin-fixkosten-after-pay");
// Erwartete Einnahme: Teil-Eingang
await p.goto(APP + "/finanzen/erwartet");
await p.click("button:has-text('Eingang')");
await p.fill("#rv-a", "200,00");
await p.click("button:has-text('Verbuchen')");
await p.waitForTimeout(1500);
await shot("fin-erwartet-after");
// Prognose 1 Jahr + Szenario
await p.goto(APP + "/finanzen/prognose?tage=365");
await p.fill("#sc-m", "100");
await p.waitForTimeout(800);
await shot("fin-prognose-365");
// Familienbereich
await ctx.addCookies([{ name: "mynivo-scope", value: "family", url: APP }]);
for (const path of ["", "/fixkosten", "/aufteilung"]) {
  const r = await p.goto(APP + "/finanzen" + path);
  await p.waitForTimeout(700);
  console.log("family", path || "/", r.status());
  await shot("fam-fin" + (path.replace("/", "-") || "-overview"));
}
// Mobil
await p.setViewportSize({ width: 390, height: 844 });
await ctx.addCookies([{ name: "mynivo-scope", value: "me", url: APP }]);
await p.goto(APP + "/finanzen/prognose");
await p.waitForTimeout(800);
await shot("fin-prognose-mobile");

const paid = chk(await c.from("transactions").select("amount_cents, recurring_due_date, description").not("recurring_id", "is", null), "paid");
const ei = chk(await c.from("expected_income").select("status, received_cents"), "ei");
console.log("paid:", JSON.stringify(paid), "expected:", JSON.stringify(ei));
console.log("errors:", JSON.stringify(errors.filter((e) => !/caret/i.test(e)).slice(0, 10), null, 1));
await b.close();
await admin.auth.admin.deleteUser(uid);
