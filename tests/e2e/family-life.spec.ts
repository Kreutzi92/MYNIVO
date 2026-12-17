import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, fullPage: true });
};
const dialog = (p: Page) => p.getByRole("dialog");

let anna: E2EUser, ben: E2EUser;
test.beforeAll(async () => {
  anna = await makeUser("Anna");
  ben = await makeUser("Ben");
  await makeHousehold(anna, ben);
});
test.afterAll(async () => cleanup(anna, ben));

test("Familie: Kind anlegen, Wunsch reservieren, Taschengeld", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/familie?neu=kind");
  await a.page.fill("#c-n", "Mia");
  await a.page.fill("#c-b", "2018-05-04");
  await a.page.selectOption("#c-i", "school");
  await a.page.fill("#c-k", "3b");
  await a.page.fill("#c-a", "5");
  await a.page.selectOption("#c-ai", "weekly");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(a.page).toHaveURL(/\/familie\/kind\//);
  await expect(a.page.getByRole("heading", { name: "Mia" })).toBeVisible();
  await expect(a.page.getByText("5,00 € pro Woche")).toBeVisible();

  await a.page.getByRole("radio", { name: "Wünsche" }).click();
  await a.page.getByRole("button", { name: "Wunsch" }).click();
  await a.page.fill("#w-t", "Lego-Baumhaus");
  await a.page.fill("#w-p", "39,99");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Wunsch notiert.")).toBeVisible();
  const childUrl = a.page.url();

  // Ben reserviert – Anna sieht „reserviert: Ben“ und kann nicht doppelt reservieren
  const b = await newSession(browser, ben, "family");
  await b.page.goto(childUrl);
  await b.page.getByRole("radio", { name: "Wünsche" }).click();
  await b.page.getByRole("button", { name: "Reservieren" }).click();
  await expect(b.page.getByText("von dir reserviert")).toBeVisible();
  await a.page.reload();
  await a.page.getByRole("radio", { name: "Wünsche" }).click();
  await expect(a.page.getByText("reserviert: Ben")).toBeVisible();

  await a.page.getByRole("radio", { name: "Taschengeld" }).click();
  await a.page.getByRole("button", { name: "Buchen" }).click();
  await expect(a.page.locator("#l-a")).toHaveValue("5,00");
  await dialog(a.page).getByRole("button", { name: "Buchen" }).click();
  await expect(a.page.getByText("Gebucht.")).toBeVisible();
  await a.page.getByRole("button", { name: "Buchen" }).click();
  await a.page.selectOption("#l-k", "spend");
  await a.page.fill("#l-a", "1,50");
  await a.page.fill("#l-r", "Comic");
  await dialog(a.page).getByRole("button", { name: "Buchen" }).click();
  await expect(a.page.getByText("3,50 €").first()).toBeVisible();
  await shot(a.page, "child-money");
  await a.context.close(); await b.context.close();
});

test("Fahrzeug: Verbrauch und Buchung genau einmal", async ({ browser }) => {
  const { data: acc } = await anna.client.from("accounts").insert({ owner_id: anna.id, name: "Girokonto" }).select("id").single();
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/fahrzeuge?neu=fahrzeug");
  await a.page.fill("#v-n", "Kombi");
  await a.page.fill("#v-o", "42000");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await a.page.getByRole("link", { name: /Kombi/ }).click();
  for (const [km, l, eur] of [["42000", "40", "70"], ["42600", "36", "64,80"]]) {
    await a.page.getByRole("button", { name: "Tanken" }).click();
    await a.page.fill("#f-o", km);
    await a.page.fill("#f-l", l);
    await a.page.fill("#f-t", eur);
    await a.page.selectOption("#acc", acc!.id);
    await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
    await expect(a.page.getByText("Tankung gespeichert und als Ausgabe gebucht.")).toBeVisible();
  }
  await expect(a.page.getByText("6 l/100 km")).toBeVisible();
  // km-Stand rückwärts wird abgelehnt
  await a.page.getByRole("button", { name: "Tanken" }).click();
  await a.page.fill("#f-o", "41000");
  await a.page.fill("#f-l", "10");
  await a.page.fill("#f-t", "18");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(dialog(a.page).getByText("Kleiner als zuletzt.")).toBeVisible();
  await a.page.keyboard.press("Escape");
  const { data: tx } = await anna.client.from("transactions").select("amount_cents, source").eq("source", "vehicle");
  expect(tx?.map((t) => t.amount_cents).sort((x, y) => x - y)).toEqual([-7000, -6480]);
  await shot(a.page, "vehicle");
  await a.context.close();
});

test("Dokumente: Upload, Vorschau, Haushalt vs. privat", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/dokumente?neu=dokument");
  await a.page.setInputFiles("#doc-file", path.join(__dirname, "assets", "Rechnung_Strom_2026.pdf"));
  await expect(a.page.locator("#d-t")).toHaveValue("Rechnung Strom 2026");
  await expect(a.page.locator("#d-c")).toHaveValue("invoices");
  await a.page.fill("#d-g", "strom, wohnung");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Dokument gespeichert.")).toBeVisible();
  await a.page.getByRole("button", { name: /^Rechnung Strom 2026 Rechnungen/ }).click();
  await expect(a.page.locator("iframe[title='Rechnung Strom 2026']")).toBeVisible();
  await a.page.keyboard.press("Escape");

  // Suche nach Tag
  await a.page.getByLabel("Dokumente durchsuchen").fill("wohnung");
  await a.page.keyboard.press("Enter");
  await expect(a.page.getByRole("button", { name: /^Rechnung Strom 2026 Rechnungen/ })).toBeVisible();

  // Ben (Erwachsener) sieht das Haushaltsdokument, aber kein privates von Anna
  await anna.client.storage.from("documents").upload(`${anna.id}/00000000-0000-4000-8000-000000000001.pdf`, new Blob(["%PDF-1.4"], { type: "application/pdf" }), { contentType: "application/pdf" });
  await anna.client.from("documents").insert({ owner_id: anna.id, title: "Privater Arztbrief", storage_path: `${anna.id}/00000000-0000-4000-8000-000000000001.pdf`, mime_type: "application/pdf", size_bytes: 8 });
  const b = await newSession(browser, ben, "family");
  await b.page.goto("/dokumente");
  await expect(b.page.getByRole("button", { name: /^Rechnung Strom 2026 Rechnungen/ })).toBeVisible();
  await expect(b.page.getByText("Privater Arztbrief")).toHaveCount(0);
  const { data: files } = await ben.client.storage.from("documents").list(anna.id);
  expect((files ?? []).map((f) => f.name)).not.toContain("00000000-0000-4000-8000-000000000001.pdf");
  await shot(a.page, "documents");
  await a.context.close(); await b.context.close();
});

test("Essen: Rezept, Wochenplan, fehlende Zutaten einkaufen", async ({ browser }) => {
  const { data: list } = await anna.client.from("shopping_lists").insert({ owner_id: anna.id, name: "Wocheneinkauf" }).select("id").single();
  await anna.client.from("inventory").insert({ owner_id: anna.id, name: "Zwiebeln", quantity: 5 });
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/essen/rezepte?neu=rezept");
  await a.page.fill("#r-t", "Bolognese");
  await a.page.fill("#r-s", "4");
  await a.page.fill("#r-i", "500 g Hackfleisch\n2 Zwiebeln\n400 g Spaghetti");
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Rezept gespeichert.")).toBeVisible();
  await a.page.getByRole("button", { name: /Bolognese/ }).first().click();
  await a.page.getByRole("button", { name: "Mehr Portionen" }).click();
  await a.page.getByRole("button", { name: "Mehr Portionen" }).click();
  await expect(dialog(a.page).getByText("750 g")).toBeVisible(); // 500 g × 6/4
  await a.page.keyboard.press("Escape");

  await a.page.goto("/essen");
  await a.page.getByRole("button", { name: /^Abend am/ }).last().click();
  await a.page.selectOption("#m-r", { label: "Bolognese" });
  await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Eingeplant.")).toBeVisible();
  await a.page.getByRole("button", { name: "Fehlendes einkaufen" }).click();
  await expect(a.page.getByText("2 Zutaten auf die Liste gesetzt.")).toBeVisible(); // Zwiebeln sind im Vorrat
  const { data: items } = await anna.client.from("shopping_items").select("name, category").eq("list_id", list!.id);
  expect(items?.map((i) => i.name).sort()).toEqual(["Hackfleisch", "Spaghetti"]);
  expect(items?.find((i) => i.name === "Hackfleisch")?.category).toBe("fleisch_fisch");
  await shot(a.page, "meals");
  await a.context.close();
});

test("Notizen: Quick Action, Autosave, Checkliste", async ({ browser }) => {
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/notizen?neu=notiz");
  await a.page.getByLabel("Titel").fill("Packliste");
  await a.page.getByLabel("Inhalt").fill("- [ ] Ladekabel\n- [ ] Ausweis");
  await expect(a.page.getByText("Gespeichert", { exact: true })).toBeVisible({ timeout: 5000 });
  await a.page.getByRole("button", { name: "Fertig" }).click();
  await a.page.getByRole("checkbox", { name: "Ausweis" }).check();
  await expect(a.page.getByText("1/2")).toBeVisible();
  await a.page.reload();
  await expect(a.page.getByRole("checkbox", { name: "Ausweis" })).toBeChecked();
  // Leere Notiz wird beim Schließen verworfen
  await a.page.getByRole("button", { name: "Notiz", exact: true }).click();
  await a.page.getByRole("button", { name: "Fertig" }).click();
  await expect(a.page.getByText("Leere Notiz")).toHaveCount(0);
  const { count } = await anna.client.from("notes").select("id", { count: "exact", head: true });
  expect(count).toBe(1);
  await shot(a.page, "notes");
  await a.context.close();
});
