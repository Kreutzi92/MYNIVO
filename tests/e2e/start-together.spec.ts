import { test, expect } from "@playwright/test";
import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";

let anna: E2EUser, ben: E2EUser;
let hh: string;
test.beforeAll(async () => { anna = await makeUser("Anna"); ben = await makeUser("Ben"); hh = await makeHousehold(anna); });
test.afterAll(async () => cleanup(anna, ben));

// Szenario: frisch gegründeter Haushalt – die Karte führt durch die ersten Schritte und hakt sie selbst ab
test("Startet zusammen: Schritte haken sich ab, Karte lässt sich ausblenden", async ({ browser }) => {
  const { page } = await newSession(browser, anna, "family");
  const card = page.getByRole("region", { name: "Startet zusammen" });
  await expect(card).toBeVisible();
  await expect(card.getByText(/0 von 5 erledigt/)).toBeVisible();
  await expect(card.getByRole("link", { name: /Partner oder Familie einladen/ })).toHaveAttribute("href", "/einstellungen/haushalt#einladungen");

  // Ben tritt bei, eine gemeinsame Liste bekommt einen Artikel
  const { data: inv } = await anna.client.rpc("create_invitation", { p_household: hh, p_role: "adult" });
  await ben.client.rpc("accept_invitation", { p_code: inv![0].code });
  const { data: list } = await anna.client.from("shopping_lists").insert({ owner_id: anna.id, household_id: hh, visibility: "household", name: "Wocheneinkauf" }).select("id").single();
  const { error } = await anna.client.from("shopping_items").insert({ list_id: list!.id, added_by: anna.id, name: "Milch" });
  expect(error).toBeNull();

  await page.reload();
  await expect(card.getByText(/2 von 5 erledigt/)).toBeVisible();
  await expect(card.getByRole("link", { name: /Partner oder Familie einladen/ })).toHaveCount(0);

  await card.getByRole("button", { name: "Startet zusammen ausblenden" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Willkommen zurück/ })).toBeVisible();
  await expect(card).toHaveCount(0);
});
