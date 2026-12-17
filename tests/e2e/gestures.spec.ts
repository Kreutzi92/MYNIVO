import { test, expect, type Page } from "@playwright/test";
import { cleanup, makeUser, type E2EUser } from "./fixtures";

let u: E2EUser;
test.beforeAll(async () => {
  u = await makeUser("Gina");
  await u.client.from("accounts").insert({ owner_id: u.id, name: "Girokonto", type: "checking", opening_balance_cents: 100000, is_liquid: true });
});
test.afterAll(async () => cleanup(u));

/** Echter Touch-Wisch über das Chrome DevTools Protocol (Playwright kann von sich aus nur tippen). */
async function swipe(page: Page, fromX: number, toX: number, y = 420, steps = 8) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: fromX, y }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: fromX + ((toX - fromX) * i) / steps, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
}

test("Wischen: Tabs wechseln, zurück auf Unterseiten, kein Zoom und kein seitliches Verrutschen", async ({ browser }) => {
  const context = await browser.newContext({ locale: "de-DE", timezoneId: "Europe/Berlin", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await context.addCookies([{ name: "mynivo-scope", value: "me", url: "http://localhost:3000" }]);
  const page = await context.newPage();
  await page.goto("/anmelden");
  await page.fill("#email", u.email); await page.fill("#password", u.password);
  await page.click("button[type=submit]"); await page.waitForURL(/uebersicht/); await settle(page);
  await page.waitForLoadState("networkidle");

  // Zoom gesperrt, nichts ragt seitlich heraus
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /maximum-scale=1.*user-scalable=no/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Nach links wischen → nächster Tab, nach rechts → vorheriger
  await swipe(page, 300, 120);
  await page.waitForURL(/\/finanzen$/); await settle(page);
  await swipe(page, 300, 120);
  await page.waitForURL(/\/kalender/); await settle(page);
  await swipe(page, 100, 300);
  await page.waitForURL(/\/finanzen$/); await settle(page);

  // Kurzes Zucken navigiert nicht; senkrecht scrollen auch nicht
  await swipe(page, 200, 180);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/finanzen$/);

  // Waagerechte Liste (Konten-Karten) scrollt in sich, statt den Tab zu wechseln
  const row = page.getByRole("region", { name: "Konten" });
  const box = (await row.boundingBox())!;
  await swipe(page, 300, 100, box.y + 80);
  await page.waitForTimeout(400);
  await expect(page).toHaveURL(/\/finanzen$/);

  // Unterseite: nach rechts wischen = zurück
  await page.getByRole("link", { name: "Konten", exact: true }).first().click();
  await page.waitForURL(/\/finanzen\/konten/); await settle(page);
  await swipe(page, 80, 300);
  await page.waitForURL(/\/finanzen$/); await settle(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await context.close();
});
