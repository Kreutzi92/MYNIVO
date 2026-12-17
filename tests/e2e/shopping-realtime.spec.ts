import { test, expect } from "@playwright/test";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

// QA-Szenario 7: Gemeinsame Einkaufsliste – Änderungen erscheinen ohne Neuladen bei allen Mitgliedern,
// der Abschluss bucht genau eine Ausgabe.
let anna: E2EUser, ben: E2EUser;
test.beforeAll(async () => {
  anna = await makeUser("Anna");
  ben = await makeUser("Ben");
  await makeHousehold(anna, ben);
});
test.afterAll(async () => cleanup(anna, ben));

test("Einkaufsliste synchronisiert in Echtzeit und bucht genau einmal", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  const b = await newSession(browser, ben, "family");

  // Anna legt eine gemeinsame Liste an
  await a.page.goto("/einkaufen");
  await a.page.getByRole("button", { name: "Liste" }).click();
  await a.page.fill("#ln", "Wocheneinkauf");
  await a.page.getByRole("button", { name: "Speichern" }).click();
  await a.page.waitForURL(/\/einkaufen\/[0-9a-f-]{36}/);
  const listUrl = a.page.url();
  await expect(a.page.getByText("Live")).toBeVisible();

  await b.page.goto(listUrl);
  await expect(b.page.getByText("Live")).toBeVisible();

  // Anna fügt Artikel hinzu → erscheint bei Ben ohne Reload
  await a.page.fill("#quick-add", "2 kg Äpfel, Milch");
  await a.page.keyboard.press("Enter");
  await expect(b.page.getByRole("button", { name: "Milch abhaken" })).toBeVisible();
  await expect(b.page.getByText("Obst & Gemüse")).toBeVisible();

  // Ben hakt ab → bei Anna abgehakt
  await b.page.getByRole("button", { name: "Milch abhaken" }).click();
  await expect(a.page.getByRole("button", { name: "Milch zurück auf die Liste" })).toBeVisible();
  await b.page.getByRole("button", { name: "Äpfel abhaken" }).click();
  await expect(a.page.getByRole("button", { name: "Äpfel zurück auf die Liste" })).toBeVisible();

  // Anna schließt ab – Doppelklick darf nicht doppelt buchen
  const { data: acc } = await anna.client.from("accounts").insert({ owner_id: anna.id, name: "Giro E2E", type: "checking" }).select("id").single();
  await a.page.reload();
  await a.page.getByRole("button", { name: /Einkauf abschließen/ }).click();
  await a.page.fill("#ct", "7,49");
  await a.page.selectOption("#ca", acc!.id);
  const btn = a.page.getByRole("button", { name: "Abschließen" });
  await btn.dblclick();
  await expect(a.page.getByText(/Einkauf abgeschlossen/)).toBeVisible();

  // Liste ist bei beiden leer (Realtime-Delete)
  await expect(b.page.getByText("Die Liste ist leer")).toBeVisible();
  const { data: txs } = await anna.client.from("transactions").select("amount_cents").eq("account_id", acc!.id);
  expect(txs).toEqual([{ amount_cents: -749 }]);
  const { count } = await anna.client.from("shopping_receipts").select("id", { count: "exact", head: true });
  expect(count).toBe(1);

  await a.context.close();
  await b.context.close();
});
