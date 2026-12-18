import { test, expect } from "@playwright/test";
import { cleanup, makeUser, newSession, type E2EUser } from "./fixtures";

/** Ein Vertrag, viele Stellen: Fahrzeug → Fixkosten → Kalender → Erinnerung. Fiktive Testdaten. */
let anna: E2EUser;
test.beforeAll(async () => { anna = await makeUser("Anna"); });
test.afterAll(async () => { await cleanup(anna); });

const isoIn = (days: number) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
function addMonths(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number);
  const t = y * 12 + (m - 1) + n, ny = Math.floor(t / 12), nm = t % 12;
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate();
  return new Date(Date.UTC(ny, nm, Math.min(d, last))).toISOString().slice(0, 10);
}
const de = (iso: string) => iso.split("-").reverse().join(".");

test("Kfz-Versicherung: einmal eintragen, überall sichtbar", async ({ browser }) => {
  await anna.client.from("accounts").insert({ owner_id: anna.id, name: "Girokonto" });
  // Altbestand: Versicherung nur als Betrag am Fahrzeug
  const { data: car } = await anna.client.from("vehicles").insert({ owner_id: anna.id, name: "Kombi", fuel_type: "petrol", insurance_yearly_cents: 48000 }).select("id").single();
  const a = await newSession(browser, anna, "me");
  await a.page.goto(`/fahrzeuge/${car!.id}`);
  await expect(a.page.getByText("Verträge & laufende Kosten")).toBeVisible();

  // Übernehmen: Betrag ist vorbelegt, Vertragsende so, dass die Frist in ~2 Wochen abläuft
  await a.page.getByRole("button", { name: "Versicherung übernehmen" }).click();
  const dlg = a.page.getByRole("dialog");
  await expect(dlg.locator("#ra")).toHaveValue("480,00");
  // Vertragsende = in 14 Tagen + 1 Monat → letzter Kündigungstag liegt in ~2 Wochen (unabhängig vom Testdatum)
  const end = addMonths(isoIn(14), 1);
  const lastDay = addMonths(end, -1);
  await dlg.locator("#rce").fill(end);
  await dlg.getByRole("button", { name: "Speichern" }).click();
  await expect(a.page.getByText("Fixkosten gespeichert.")).toBeVisible();
  await expect(a.page.getByRole("button", { name: "Versicherung übernehmen" })).toHaveCount(0);
  await expect(a.page.getByText(`kündbar bis ${de(lastDay)}`)).toBeVisible();

  const { data: rec } = await anna.client.from("recurring_transactions").select("vehicle_id, notice_months, amount_cents").single();
  expect(rec).toEqual({ vehicle_id: car!.id, notice_months: 1, amount_cents: -48000 });

  // Fixkosten kennt das Fahrzeug
  await a.page.goto("/finanzen/fixkosten");
  await expect(a.page.getByText("🚗 Kombi").first()).toBeVisible();

  // Kalender: virtueller Fristen-Kalender, schreibgeschützt, verlinkt zurück
  await a.page.goto(`/kalender?ansicht=liste&datum=${lastDay}`);
  const entry = a.page.getByText("Letzter Kündigungstag: Kfz-Versicherung (Kombi)").first();
  await expect(entry).toBeVisible();
  await entry.click();
  await expect(a.page.getByRole("dialog").getByText("Automatisch aus Verträgen & Fahrzeugen")).toBeVisible();
  await expect(a.page.getByRole("dialog").getByRole("button", { name: "Bearbeiten" })).toHaveCount(0);
  await a.page.getByRole("dialog").getByRole("link", { name: "Öffnen" }).click();
  await a.page.waitForURL(new RegExp(`/fahrzeuge/${car!.id}`));

  // Erinnerung entsteht ohne Besuch der Benachrichtigungen (täglicher Lauf beim App-Start)
  await expect.poll(async () => {
    const { data } = await anna.client.from("notifications").select("title").eq("type", "contract.notice");
    return data?.map((n) => n.title) ?? [];
  }, { timeout: 15000 }).toEqual(["Kündigungsfrist: Kfz-Versicherung"]);
  await a.context.close();
});
