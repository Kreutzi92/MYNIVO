import { test, expect } from "@playwright/test";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

let anna: E2EUser, ben: E2EUser;
let hh: string;
test.beforeAll(async () => {
  anna = await makeUser("Anna");
  ben = await makeUser("Ben");
  hh = await makeHousehold(anna, ben);
});
test.afterAll(async () => cleanup(anna, ben));

const dialog = (p: import("@playwright/test").Page) => p.getByRole("dialog");

test("Ein Bereich: Gemeinsames + eigenes Privates, Partner sieht nur Gemeinsames", async ({ browser }) => {
  // Fiktive Daten: gemeinsames Konto + private Konten
  const { data: shared } = await anna.client.from("accounts").insert({ owner_id: anna.id, household_id: hh, visibility: "household", name: "Haushaltskasse", opening_balance_cents: 200000 }).select("id").single();
  const { data: mine } = await anna.client.from("accounts").insert({ owner_id: anna.id, name: "Annas Giro", opening_balance_cents: 50000 }).select("id").single();
  await anna.client.from("notes").insert({ owner_id: anna.id, household_id: hh, visibility: "household", title: "Urlaubsideen" });
  await anna.client.from("notes").insert({ owner_id: anna.id, title: "Geschenk für Ben" });
  const rec = (o: Record<string, unknown>) => ({ owner_id: anna.id, kind: "expense", frequency: "monthly", start_date: "2026-01-01", ...o });
  await anna.client.from("recurring_transactions").insert([
    rec({ account_id: shared!.id, name: "Miete", amount_cents: -95000, obligation_type: "rent" }),
    rec({ account_id: shared!.id, name: "Haftpflicht", amount_cents: -6000, obligation_type: "insurance", frequency: "yearly" }),
    rec({ account_id: mine!.id, name: "Musik-Abo", amount_cents: -1099, obligation_type: "subscription" }),
  ]);

  const a = await newSession(browser, anna);
  // Kein Umschalter mehr – der Haushalt steht oben
  await expect(a.page.getByRole("radiogroup", { name: "Bereich wählen" })).toHaveCount(0);

  // Notizen: beide sichtbar, die private mit Schloss
  await a.page.goto("/notizen");
  await expect(a.page.getByText("Urlaubsideen")).toBeVisible();
  const privNote = a.page.locator("p", { hasText: "Geschenk für Ben" });
  await expect(privNote.getByLabel("Privat – nur für dich sichtbar")).toBeVisible();

  // Fixkosten & Abos: gemeinsam und privat getrennt summiert
  await a.page.goto("/finanzen/fixkosten");
  const sharedHero = a.page.getByRole("region", { name: "Gemeinsame Fixkosten & Abos" });
  await expect(sharedHero).toContainText("955,00 €"); // 950 + 60/12
  await expect(sharedHero).toContainText("11.460,00 € im Jahr");
  const privHero = a.page.getByRole("region", { name: "🔒 Deine privaten Fixkosten & Abos" });
  await expect(privHero).toContainText("10,99 €");
  await expect(privHero).toContainText("1 Abo ·");

  // Neues Abo per Schnellvorlage – Live-Umrechnung auf Monat/Jahr
  await a.page.getByRole("button", { name: "Eintragen" }).click();
  await dialog(a.page).getByRole("button", { name: "Streaming" }).click();
  await expect(a.page.locator("#rn")).toHaveValue("Streaming");
  await a.page.fill("#ra", "12,99");
  await expect(dialog(a.page).getByText("pro Jahr")).toContainText("155,88 €");
  await a.page.selectOption("#racc", shared!.id);
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(sharedHero).toContainText("967,99 €");
  await expect(sharedHero).toContainText("1 Abo ·");

  // Finanz-Übersicht: gemeinsam groß, privater Spielraum getrennt
  await a.page.goto("/finanzen");
  await expect(a.page.getByText("Gemeinsam frei bis")).toBeVisible();
  await expect(a.page.getByRole("link", { name: "Dein privater Spielraum" })).toContainText("Nur für dich sichtbar");
  await expect(a.page.getByRole("link", { name: "Fixkosten und Abos" })).toContainText("967,99 €");

  // Ben sieht das Gemeinsame, aber nichts Privates von Anna
  const b = await newSession(browser, ben);
  await b.page.goto("/notizen");
  await expect(b.page.getByText("Urlaubsideen")).toBeVisible();
  await expect(b.page.getByText("Geschenk für Ben")).toHaveCount(0);
  await b.page.goto("/finanzen/fixkosten");
  await expect(b.page.getByText("Miete").first()).toBeVisible();
  await expect(b.page.getByText("Musik-Abo")).toHaveCount(0);
  await expect(b.page.getByRole("region", { name: "Gemeinsame Fixkosten & Abos" })).toContainText("967,99 €");
  await b.page.goto("/finanzen/konten");
  await expect(b.page.getByText("Haushaltskasse")).toBeVisible();
  await expect(b.page.getByText("Annas Giro")).toHaveCount(0);

  // Ben legt eine private Notiz an – Anna sieht sie nicht
  await b.page.goto("/notizen");
  await b.page.getByRole("button", { name: "Private Notiz" }).click();
  await b.page.getByLabel("Titel").fill("Überraschung für Anna");
  await expect(b.page.getByText("Gespeichert", { exact: true })).toBeVisible({ timeout: 5000 });
  await b.page.getByRole("button", { name: "Fertig" }).click();
  await expect.poll(async () => {
    const { data } = await ben.client.from("notes").select("household_id, body, title").eq("owner_id", ben.id);
    return data?.length ? { privat: data[0].household_id === null, text: `${data[0].title}${data[0].body}` } : null;
  }, { timeout: 10_000 }).toEqual({ privat: true, text: expect.stringContaining("Überraschung") });
  await a.page.goto("/notizen");
  await expect(a.page.getByText("Überraschung")).toHaveCount(0);

  await a.context.close(); await b.context.close();
});
