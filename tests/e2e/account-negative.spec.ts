import { test, expect } from "@playwright/test";
import { cleanup, makeUser, newSession, type E2EUser } from "./fixtures";

let carla: E2EUser;
test.beforeAll(async () => { carla = await makeUser("Carla"); });
test.afterAll(async () => cleanup(carla));

// Szenario: Girokonto im Dispo – auf dem iPhone gibt es keine Minus-Taste, daher ±-Umschalter
test("Konto mit negativem Anfangssaldo anlegen und bearbeiten", async ({ browser }) => {
  const { page } = await newSession(browser, carla, "me");
  await page.goto("/finanzen/konten?neu=konto");
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Name").fill("Giro Dispo");
  await dlg.getByLabel("Anfangssaldo").fill("1.234,56");
  await dlg.getByRole("button", { name: /auf negativ umschalten/ }).click();
  await dlg.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("-1.234,56 €").first()).toBeVisible();

  // Ein getipptes Minus (Hardware-Tastatur) funktioniert ebenfalls
  await page.goto("/finanzen/konten?neu=konto");
  await dlg.getByLabel("Name").fill("Kreditkarte");
  await dlg.getByLabel("Anfangssaldo").fill("-89,90");
  await expect(dlg.getByRole("button", { name: /Betrag ist negativ/ })).toBeVisible();
  await dlg.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("-89,90 €").first()).toBeVisible();
});

// Szenario: Konto im Minus mit Dispo – frei verfügbar bleibt ehrlich, der Dispo wird als Spielraum gezeigt
test("Dispo: Rahmen erfassen, Nutzung und Spielraum anzeigen", async ({ browser }) => {
  const dora = await makeUser("Dora");
  try {
    const { page } = await newSession(browser, dora, "me");
    await page.goto("/finanzen/konten?neu=konto");
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Name").fill("Giro mit Dispo");
    await dlg.getByLabel("Anfangssaldo").fill("850");
    await dlg.getByRole("button", { name: /auf negativ umschalten/ }).click();
    await dlg.getByLabel("Dispo / Kreditrahmen").fill("2.000");
    await dlg.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("noch 1.150,00 € nutzbar")).toBeVisible();

    await page.goto("/finanzen");
    const hero = page.getByRole("region", { name: "Frei verfügbar" });
    await expect(hero.getByText("-850,00 €").first()).toBeVisible();
    await expect(hero.getByText("Mit Dispo noch nutzbar:")).toBeVisible();
    await expect(hero.getByText("1.150,00 €")).toBeVisible();
    await expect(hero.getByText(/Nur noch durch den Dispo gedeckt/)).toBeVisible();
    await expect(hero.getByText(/Mit Dispo ≈ .* pro Tag/)).toBeVisible();
    await expect(page.getByText("Dispo 850,00 € von 2.000,00 €")).toBeVisible();
  } finally {
    await cleanup(dora);
  }
});
