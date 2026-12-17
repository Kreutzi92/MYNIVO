import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { admin, cleanup, makeHousehold, makeUser, type E2EUser } from "./fixtures";

let bjoern: E2EUser;
let hh: string;
let partnerId: string | null = null;
test.beforeAll(async () => { bjoern = await makeUser("Bjoern"); hh = await makeHousehold(bjoern); });
test.afterAll(async () => {
  await cleanup(bjoern);
  if (partnerId) await admin().auth.admin.deleteUser(partnerId);
});

// Szenario aus dem echten Leben: Einladungslink geöffnet, registriert, Bestätigungsmail auf einem
// anderen Gerät/in der Mail-App geöffnet → dort angemeldet. Sie muss trotzdem im Haushalt landen
// und darf im Onboarding nicht aus Versehen einen eigenen Haushalt gründen.
test("Einladungslink überlebt Registrierung auf anderem Gerät", async ({ browser }) => {
  const { data: inv, error } = await bjoern.client.rpc("create_invitation", { p_household: hh, p_role: "adult" });
  expect(error).toBeNull();
  const token = inv![0].token as string;
  const email = `partnerin-${randomUUID().slice(0, 6)}@mynivo.test`;
  const password = `Pw-${randomUUID()}`;

  // Gerät 1: Link öffnen → Anmelden → „Konto erstellen“ → registrieren
  const dev1 = await browser.newContext({ locale: "de-DE" });
  const p1 = await dev1.newPage();
  await p1.goto(`/einladung/${token}`);
  await expect(p1).toHaveURL(/\/anmelden\?weiter=/);
  await p1.getByRole("link", { name: "Konto erstellen" }).click();
  await p1.fill("#first_name", "Isa");
  await p1.fill("#email", email);
  await p1.fill("#password", password);
  await p1.locator('input[name="consent"]').check();
  await p1.getByRole("button", { name: /Konto erstellen|Registrieren/ }).click();
  await expect(p1.getByText(/Fast geschafft|Bestätigung/)).toBeVisible();
  await dev1.close();

  // Bestätigung (simuliert den Klick in der Mail-App)
  const { data: list } = await admin().auth.admin.listUsers({ perPage: 200 });
  const user = list.users.find((u) => u.email === email)!;
  partnerId = user.id;
  expect(user.user_metadata.invite_token).toBe(token);
  await admin().auth.admin.updateUserById(user.id, { email_confirm: true });

  // Gerät 2 (kein Cookie): normal anmelden → landet bei der Einladung statt bei „Haushalt gründen“
  const dev2 = await browser.newContext({ locale: "de-DE" });
  const p2 = await dev2.newPage();
  await p2.goto("/anmelden");
  await p2.fill("#email", email);
  await p2.fill("#password", password);
  await p2.click("button[type=submit]");
  await expect(p2).toHaveURL(new RegExp(`/einladung/${token}`));
  await expect(p2.getByRole("heading", { name: "Einladung zu „Familie Bjoern“" })).toBeVisible();
  await p2.getByRole("button", { name: "Haushalt beitreten" }).click();
  await expect(p2).toHaveURL(/\/onboarding/);

  const { data: m } = await admin().from("household_members").select("household_id, role, status").eq("user_id", user.id);
  expect(m).toEqual([{ household_id: hh, role: "adult", status: "active" }]);
  // Merker ist verbraucht – kein erneutes Umleiten
  const { data: after } = await admin().auth.admin.getUserById(user.id);
  expect(after.user?.user_metadata.invite_token ?? null).toBeNull();
  await dev2.close();
});

test("Bereits mit eigenem Haushalt: Code-Eingabe steht oben und führt in die Familie", async ({ browser }) => {
  const isa = await makeUser("Isa");
  try {
    await makeHousehold(isa); // aus Versehen eigener Haushalt
    const { data: inv } = await bjoern.client.rpc("create_invitation", { p_household: hh, p_role: "adult" });
    const ctx = await browser.newContext({ locale: "de-DE" });
    const page = await ctx.newPage();
    await page.goto("/anmelden");
    await page.fill("#email", isa.email); await page.fill("#password", isa.password);
    await page.click("button[type=submit]"); await page.waitForURL(/uebersicht/);
    await page.getByRole("link", { name: "Selbst eingeladen worden? Code eingeben" }).click();
    await page.waitForURL(/einstellungen\/haushalt/);
    await page.getByLabel("Einladungscode").first().fill(inv![0].code);
    await page.getByRole("button", { name: "Beitreten" }).first().click();
    await expect(page.getByText("Willkommen im Haushalt!")).toBeVisible();
    const { data: s } = await isa.client.from("user_settings").select("active_household_id").eq("user_id", isa.id).single();
    expect(s?.active_household_id).toBe(hh);
    await ctx.close();
  } finally {
    await cleanup(isa);
  }
});
