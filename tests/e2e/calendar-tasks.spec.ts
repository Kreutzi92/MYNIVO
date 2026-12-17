import { test, expect, type Page } from "@playwright/test";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png`, fullPage: true });
};

let anna: E2EUser, ben: E2EUser;
test.beforeAll(async () => {
  anna = await makeUser("Anna");
  ben = await makeUser("Ben");
  const hh = await makeHousehold(anna, ben);
  for (const [u, row] of [
    [anna, { owner_id: anna.id, name: "Mein Kalender", is_default: true }],
    [anna, { owner_id: anna.id, household_id: hh, visibility: "household", name: "Familienkalender", is_default: true }],
    [ben, { owner_id: ben.id, name: "Bens Kalender", is_default: true }],
  ] as const) {
    const { error } = await u.client.from("calendars").insert(row);
    if (error) throw new Error(`Kalender anlegen: ${error.message}`);
  }
});
test.afterAll(async () => cleanup(anna, ben));

test("Privater Termin erscheint beim Partner nur als „Belegt“", async ({ browser }) => {
  const a = await newSession(browser, anna, "me");
  await a.page.goto("/kalender?neu=termin");
  await a.page.fill("#ev-t", "Geheimer Arzttermin");
  await a.page.getByLabel("Beginn Uhrzeit").fill("10:00");
  await a.page.getByLabel("Ende Uhrzeit").fill("11:00");
  await a.page.getByText("Im Haushalt als „belegt“ anzeigen").click();
  await a.page.getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Termin gespeichert.")).toBeVisible();
  await expect(a.page.getByRole("button", { name: /Geheimer Arzttermin/ }).first()).toBeVisible();
  await shot(a.page, "cal-week-anna");

  const b = await newSession(browser, ben, "family");
  await b.page.goto("/kalender");
  await expect(b.page.getByText(/Belegt · Anna/).first()).toBeVisible();
  await expect(b.page.getByText("Geheimer Arzttermin")).toHaveCount(0);
  await shot(b.page, "cal-week-ben-family");
  // Auch in der API-Antwort steht kein Titel
  const { data } = await ben.client.from("events").select("title");
  expect((data ?? []).map((e) => e.title)).not.toContain("Geheimer Arzttermin");

  await b.page.goto("/kalender?ansicht=monat");
  await shot(b.page, "cal-month-ben");
  await a.context.close(); await b.context.close();
});

test("Serientermin: einzelnes Vorkommen löschen", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/kalender?ansicht=liste&neu=termin");
  await a.page.fill("#ev-t", "Schwimmkurs");
  await a.page.selectOption("#ev-r", "WEEKLY");
  await a.page.getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Termin gespeichert.")).toBeVisible();
  const items = a.page.getByRole("button", { name: /Schwimmkurs/ });
  await expect(items).toHaveCount(5);
  await items.nth(1).click();
  await a.page.getByRole("button", { name: "Nur diesen" }).click();
  await expect(a.page.getByText("Termin an diesem Tag entfernt.")).toBeVisible();
  await expect(a.page.getByRole("button", { name: /Schwimmkurs/ })).toHaveCount(4);
  await shot(a.page, "cal-agenda");
  await a.context.close();
});

test("Aufgaben: Schnell-Erfassung, Zuweisung, Erledigen", async ({ browser }) => {
  const a = await newSession(browser, anna, "family");
  await a.page.goto("/aufgaben");
  await a.page.fill("#quick-task", "Müll rausbringen heute!");
  await a.page.keyboard.press("Enter");
  await expect(a.page.getByRole("button", { name: "Müll rausbringen erledigen" })).toBeVisible();
  await expect(a.page.getByText("Hoch")).toBeVisible();

  const b = await newSession(browser, ben, "family");
  await b.page.goto("/aufgaben");
  await b.page.getByRole("button", { name: "Müll rausbringen erledigen" }).click();
  // Realtime: bei Anna verschwindet die Aufgabe aus „Offen“
  await expect(a.page.getByRole("button", { name: "Müll rausbringen erledigen" })).toHaveCount(0, { timeout: 10_000 });
  await shot(a.page, "tasks-anna");

  // Haushaltsplan mit Rotation
  await a.page.goto("/aufgaben/haushaltsplan");
  await a.page.getByRole("button", { name: "Hausarbeit" }).click();
  await a.page.fill("#cn", "Bad putzen");
  await a.page.getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Haushaltsaufgabe gespeichert.")).toBeVisible();
  await a.page.reload();
  await expect(a.page.getByText(/Jetzt: (Anna|Ben)/)).toBeVisible();
  await shot(a.page, "chores");
  await a.context.close(); await b.context.close();
});
