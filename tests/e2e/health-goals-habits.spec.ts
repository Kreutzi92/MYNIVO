import { test, expect, type Page } from "@playwright/test";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, fullPage: true });
};

let anna: E2EUser, ben: E2EUser;
test.beforeAll(async () => {
  anna = await makeUser("Anna");
  ben = await makeUser("Ben");
  await makeHousehold(anna, ben);
});
test.afterAll(async () => cleanup(anna, ben));

test("Gesundheit: Check-in, Gewicht, Medikament – und privat", async ({ browser }) => {
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/gesundheit");
  await a.page.getByRole("radio", { name: "Gut", exact: true }).click();
  await expect(a.page.getByRole("radio", { name: "Gut", exact: true })).toHaveAttribute("aria-checked", "true");

  // Schnell-Erfassung in deutscher Schreibweise
  await a.page.getByLabel("Gewicht (kg)").fill("72,5");
  await a.page.getByRole("button", { name: "Gewicht speichern" }).click();
  await expect(a.page.getByText("72,5 kg").first()).toBeVisible();
  await a.page.getByLabel("Wasser (ml)").fill("1.500");
  await a.page.getByRole("button", { name: "Wasser speichern" }).click();
  await expect(a.page.getByText("Wasser heute: 1.500 ml")).toBeVisible();

  // Quick Action ?neu=gewicht mit Validierung
  await a.page.goto("/gesundheit?neu=gewicht");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.locator("#he-v:invalid")).toHaveCount(1); // Browser-Pflichtfeld
  await a.page.fill("#he-v", "71.8");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Gespeichert.")).toBeVisible();

  await a.page.getByRole("button", { name: "Hinzufügen" }).click();
  await a.page.fill("#md-n", "Vitamin D");
  await a.page.fill("#md-t", "08:00");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await a.page.getByRole("button", { name: "Vitamin D eingenommen" }).click();
  await expect(a.page.getByText(/heute 1\/1/)).toBeVisible();
  await shot(a.page, "health");

  // Partner sieht nichts – weder in der App noch per API
  const b = await newSession(browser, ben, "family");
  await b.page.goto("/gesundheit");
  await expect(b.page.getByText("Gesundheitsdaten werden nie mit dem Haushalt geteilt.")).toBeVisible();
  await expect(b.page.getByText("Vitamin D")).toHaveCount(0);
  for (const t of ["health_entries", "mood_entries", "medications"] as const) {
    const { data } = await ben.client.from(t).select("*");
    expect(data ?? []).toHaveLength(0);
  }
  await a.context.close(); await b.context.close();
});

test("Ziele: anlegen, Fortschritt, Meilenstein, erreicht", async ({ browser }) => {
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/ziele?neu=ziel");
  await a.page.fill("#g-t", "Abnehmen");
  await a.page.fill("#g-u", "kg");
  await a.page.fill("#g-s", "80");
  await a.page.fill("#g-z", "80");
  await a.page.fill("#g-m", "Erste Etappe = 77,5");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByRole("alert").filter({ hasText: "Zielwert muss sich vom Startwert unterscheiden." })).toBeVisible();
  await a.page.fill("#g-z", "75");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Ziel angelegt.")).toBeVisible();
  await expect(a.page.getByText("Nächster Meilenstein: Erste Etappe (77,5 kg)")).toBeVisible();

  await a.page.getByRole("button", { name: "Fortschritt eintragen" }).click();
  await a.page.fill("#gu-v", "77");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Fortschritt gespeichert.")).toBeVisible();
  await expect(a.page.getByText("60 %", { exact: true })).toBeVisible();
  await expect(a.page.getByText(/Nächster Meilenstein/)).toHaveCount(0); // automatisch erreicht

  await a.page.getByRole("button", { name: "Fortschritt eintragen" }).click();
  await a.page.fill("#gu-v", "74,8");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Glückwunsch – Ziel erreicht! 🎉")).toBeVisible();
  await a.page.getByRole("radio", { name: /Abgeschlossen/ }).click();
  await expect(a.page.getByText("Erreicht", { exact: true })).toBeVisible();
  await shot(a.page, "goals");
  await a.context.close();
});

test("Gewohnheiten: abhaken, Serie, Zähler, gemeinsam", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/gewohnheiten?neu=gewohnheit");
  await a.page.fill("#h-n", "Wasser trinken");
  await a.page.fill("#h-t", "8");
  await a.page.getByRole("button", { name: "Wasser", exact: true }).click();
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Gewohnheit gespeichert.")).toBeVisible();
  for (let i = 0; i < 3; i++) await a.page.getByRole("button", { name: "Wasser trinken: eins mehr" }).click();
  await expect(a.page.getByText("3 / 8")).toBeVisible();

  await a.page.getByRole("button", { name: "Gewohnheit" }).click();
  await a.page.fill("#h-n", "Lesen");
  await a.page.getByRole("dialog").getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Gewohnheit gespeichert.")).toBeVisible();
  const card = a.page.locator("div", { has: a.page.getByText("Lesen", { exact: true }) }).filter({ has: a.page.getByRole("group") }).last();
  const days = card.getByRole("group").getByRole("button");
  await days.nth(5).click(); // gestern
  await days.nth(6).click(); // heute
  await expect(card.getByText("2", { exact: true }).first()).toBeVisible();
  await expect(card.getByText("Tage Serie")).toBeVisible();

  // Ben sieht die gemeinsame Gewohnheit und Anna als „auch dabei“
  const b = await newSession(browser, ben, "family");
  await b.page.goto("/gewohnheiten");
  await expect(b.page.getByText("Lesen", { exact: true })).toBeVisible();
  await expect(b.page.getByText("auch dabei").first()).toBeVisible();
  await shot(a.page, "habits");
  await a.context.close(); await b.context.close();
});
