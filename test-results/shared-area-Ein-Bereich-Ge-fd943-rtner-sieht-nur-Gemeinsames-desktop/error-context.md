# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: shared-area.spec.ts >> Ein Bereich: Gemeinsames + eigenes Privates, Partner sieht nur Gemeinsames
- Location: tests/e2e/shared-area.spec.ts:15:5

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: getByRole('region', { name: '🔒 Deine privaten Fixkosten & Abos' })
Expected substring: "1 Abos"
Received string:    "🔒 Deine privaten Fixkosten & Abos10,99 €/ Monat131,88 € im Jahr · 1 Posten Abos & Mitgliedschaften10,99 € / Monat1 Abo · 131,88 € / JahrFeste Einnahmen0,00 € / MonatGehalt, Kindergeld …Abos & Mitgliedschaften · 110,99 €"
Timeout: 10000ms

Call log:
  - Expect "toContainText" getByRole('region', { name: '🔒 Deine privaten Fixkosten & Abos' }) with timeout 10000ms
  - waiting for getByRole('region', { name: '🔒 Deine privaten Fixkosten & Abos' })
    24 × locator resolved to <section aria-label="🔒 Deine privaten Fixkosten & Abos" class="glass-card relative overflow-hidden rounded-[28px] p-5 lg:p-7">…</section>
       - unexpected value "🔒 Deine privaten Fixkosten & Abos10,99 €/ Monat131,88 € im Jahr · 1 Posten Abos & Mitgliedschaften10,99 € / Monat1 Abo · 131,88 € / JahrFeste Einnahmen0,00 € / MonatGehalt, Kindergeld …Abos & Mitgliedschaften · 110,99 €"

```

```yaml
- region "🔒 Deine privaten Fixkosten & Abos":
  - paragraph: 🔒 Deine privaten Fixkosten & Abos
  - paragraph: 10,99 €/ Monat
  - paragraph: 131,88 € im Jahr · 1 Posten
  - paragraph: Abos & Mitgliedschaften
  - paragraph: 10,99 € / Monat
  - paragraph: 1 Abo · 131,88 € / Jahr
  - paragraph: Feste Einnahmen
  - paragraph: 0,00 € / Monat
  - paragraph: Gehalt, Kindergeld …
  - text: Abos & Mitgliedschaften · 1 10,99 €
```

# Test source

```ts
  1  | import { test, expect } from "@playwright/test";
  2  | import { cleanup, makeHousehold, makeUser, newSession, type E2EUser } from "./fixtures";
  3  | 
  4  | let anna: E2EUser, ben: E2EUser;
  5  | let hh: string;
  6  | test.beforeAll(async () => {
  7  |   anna = await makeUser("Anna");
  8  |   ben = await makeUser("Ben");
  9  |   hh = await makeHousehold(anna, ben);
  10 | });
  11 | test.afterAll(async () => cleanup(anna, ben));
  12 | 
  13 | const dialog = (p: import("@playwright/test").Page) => p.getByRole("dialog");
  14 | 
  15 | test("Ein Bereich: Gemeinsames + eigenes Privates, Partner sieht nur Gemeinsames", async ({ browser }) => {
  16 |   // Fiktive Daten: gemeinsames Konto + private Konten
  17 |   const { data: shared } = await anna.client.from("accounts").insert({ owner_id: anna.id, household_id: hh, visibility: "household", name: "Haushaltskasse", opening_balance_cents: 200000 }).select("id").single();
  18 |   const { data: mine } = await anna.client.from("accounts").insert({ owner_id: anna.id, name: "Annas Giro", opening_balance_cents: 50000 }).select("id").single();
  19 |   await anna.client.from("notes").insert({ owner_id: anna.id, household_id: hh, visibility: "household", title: "Urlaubsideen" });
  20 |   await anna.client.from("notes").insert({ owner_id: anna.id, title: "Geschenk für Ben" });
  21 |   const rec = (o: Record<string, unknown>) => ({ owner_id: anna.id, kind: "expense", frequency: "monthly", start_date: "2026-01-01", ...o });
  22 |   await anna.client.from("recurring_transactions").insert([
  23 |     rec({ account_id: shared!.id, name: "Miete", amount_cents: -95000, obligation_type: "rent" }),
  24 |     rec({ account_id: shared!.id, name: "Haftpflicht", amount_cents: -6000, obligation_type: "insurance", frequency: "yearly" }),
  25 |     rec({ account_id: mine!.id, name: "Musik-Abo", amount_cents: -1099, obligation_type: "subscription" }),
  26 |   ]);
  27 | 
  28 |   const a = await newSession(browser, anna);
  29 |   // Kein Umschalter mehr – der Haushalt steht oben
  30 |   await expect(a.page.getByRole("radiogroup", { name: "Bereich wählen" })).toHaveCount(0);
  31 | 
  32 |   // Notizen: beide sichtbar, die private mit Schloss
  33 |   await a.page.goto("/notizen");
  34 |   await expect(a.page.getByText("Urlaubsideen")).toBeVisible();
  35 |   const privNote = a.page.locator("p", { hasText: "Geschenk für Ben" });
  36 |   await expect(privNote.getByLabel("Privat – nur für dich sichtbar")).toBeVisible();
  37 | 
  38 |   // Fixkosten & Abos: gemeinsam und privat getrennt summiert
  39 |   await a.page.goto("/finanzen/fixkosten");
  40 |   const sharedHero = a.page.getByRole("region", { name: "Gemeinsame Fixkosten & Abos" });
  41 |   await expect(sharedHero).toContainText("955,00 €"); // 950 + 60/12
  42 |   await expect(sharedHero).toContainText("11.460,00 € im Jahr");
  43 |   const privHero = a.page.getByRole("region", { name: "🔒 Deine privaten Fixkosten & Abos" });
  44 |   await expect(privHero).toContainText("10,99 €");
> 45 |   await expect(privHero).toContainText("1 Abos");
     |                          ^ Error: expect(locator).toContainText(expected) failed
  46 | 
  47 |   // Neues Abo per Schnellvorlage – Live-Umrechnung auf Monat/Jahr
  48 |   await a.page.getByRole("button", { name: "Eintragen" }).click();
  49 |   await dialog(a.page).getByRole("button", { name: "Streaming" }).click();
  50 |   await expect(a.page.locator("#rn")).toHaveValue("Streaming");
  51 |   await a.page.fill("#ra", "12,99");
  52 |   await expect(dialog(a.page).getByText("pro Jahr")).toContainText("155,88 €");
  53 |   await a.page.selectOption("#racc", shared!.id);
  54 |   await dialog(a.page).getByRole("button", { name: "Speichern" }).click();
  55 |   await expect(sharedHero).toContainText("967,99 €");
  56 |   await expect(sharedHero).toContainText("1 Abos");
  57 | 
  58 |   // Finanz-Übersicht: gemeinsam groß, privater Spielraum getrennt
  59 |   await a.page.goto("/finanzen");
  60 |   await expect(a.page.getByText("Gemeinsam frei bis")).toBeVisible();
  61 |   await expect(a.page.getByRole("link", { name: "Dein privater Spielraum" })).toContainText("nur für dich sichtbar");
  62 |   await expect(a.page.getByRole("link", { name: "Fixkosten und Abos" })).toContainText("967,99 €");
  63 | 
  64 |   // Ben sieht das Gemeinsame, aber nichts Privates von Anna
  65 |   const b = await newSession(browser, ben);
  66 |   await b.page.goto("/notizen");
  67 |   await expect(b.page.getByText("Urlaubsideen")).toBeVisible();
  68 |   await expect(b.page.getByText("Geschenk für Ben")).toHaveCount(0);
  69 |   await b.page.goto("/finanzen/fixkosten");
  70 |   await expect(b.page.getByText("Miete").first()).toBeVisible();
  71 |   await expect(b.page.getByText("Musik-Abo")).toHaveCount(0);
  72 |   await expect(b.page.getByRole("region", { name: "Gemeinsame Fixkosten & Abos" })).toContainText("967,99 €");
  73 |   await b.page.goto("/finanzen/konten");
  74 |   await expect(b.page.getByText("Haushaltskasse")).toBeVisible();
  75 |   await expect(b.page.getByText("Annas Giro")).toHaveCount(0);
  76 | 
  77 |   // Ben legt eine private Notiz an – Anna sieht sie nicht
  78 |   await b.page.goto("/notizen");
  79 |   await b.page.getByRole("button", { name: "Private Notiz" }).click();
  80 |   await b.page.getByLabel("Titel").fill("Überraschung für Anna");
  81 |   await expect(b.page.getByText("Gespeichert", { exact: true })).toBeVisible({ timeout: 5000 });
  82 |   await b.page.getByRole("button", { name: "Fertig" }).click();
  83 |   await expect.poll(async () => {
  84 |     const { data } = await ben.client.from("notes").select("household_id, body, title").eq("owner_id", ben.id);
  85 |     return data?.length ? { privat: data[0].household_id === null, text: `${data[0].title}${data[0].body}` } : null;
  86 |   }, { timeout: 10_000 }).toEqual({ privat: true, text: expect.stringContaining("Überraschung") });
  87 |   await a.page.goto("/notizen");
  88 |   await expect(a.page.getByText("Überraschung")).toHaveCount(0);
  89 | 
  90 |   await a.context.close(); await b.context.close();
  91 | });
  92 | 
```