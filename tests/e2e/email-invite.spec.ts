import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

let anna: E2EUser;
test.beforeAll(async () => { anna = await makeUser("Anna"); await makeHousehold(anna); });
test.afterAll(async () => cleanup(anna));

// Szenario: Partnerin per E-Mail einladen – unbegrenzt gültig, Registrierung mit vorausgefüllter Adresse
test("Einladung per E-Mail anlegen und Registrierungslink vorausfüllen", async ({ browser }) => {
  const email = `partnerin-${randomUUID().slice(0, 6)}@mynivo.test`;
  const { page } = await newSession(browser, anna, "family");
  await page.goto("/einstellungen/haushalt#einladungen");
  await page.getByLabel("E-Mail-Adresse").fill(email);
  await page.getByRole("button", { name: "Einladen", exact: true }).click();
  await expect(page.getByRole("status").getByText(email)).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row.getByText("unbegrenzt gültig")).toBeVisible();

  const guest = await browser.newContext();
  const p2 = await guest.newPage();
  await p2.goto(`/registrieren?email=${encodeURIComponent(email)}`);
  await expect(p2.getByLabel("E-Mail")).toHaveValue(email);
  await expect(p2.getByText(/automatisch dazu/)).toBeVisible();
  await guest.close();
});
