import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createUser, deleteUsers, must, ok, type TestUser } from "./helpers";

/**
 * Deckt die QA-Szenarien 1–6, 8–11 und 14 aus der Anforderung ab –
 * gegen eine echte lokale Supabase-Instanz mit RLS.
 */
describe("Haushalte, Einladungen & Datenschutz", () => {
  let a: TestUser; // erstellt den Haushalt
  let b: TestUser; // tritt per Einladung bei
  let c: TestUser; // fremder Haushalt
  let householdId: string;
  let foreignHouseholdId: string;

  beforeAll(async () => {
    // Szenario 1: zwei (bzw. drei) unabhängige Accounts
    [a, b, c] = await Promise.all([createUser("Anna"), createUser("Ben"), createUser("Cleo")]);
  });

  afterAll(async () => {
    await deleteUsers(a, b, c);
  });

  it("legt für neue Nutzer Profil und Einstellungen ohne Beispieldaten an", async () => {
    const profile = must(await a.client.from("profiles").select("*").single());
    expect(profile.first_name).toBe("Anna");
    const settings = must(await a.client.from("user_settings").select("*").single());
    expect(settings.currency).toBe("EUR");
    expect(settings.timezone).toBe("Europe/Berlin");
    const { data: accounts } = await a.client.from("accounts").select("id");
    expect(accounts).toEqual([]);
  });

  it("Szenario 2: Nutzer A erstellt eine Familie", async () => {
    householdId = must(await a.client.rpc("create_household", { p_name: "Familie Test", p_type: "family" }));
    const members = must(await a.client.from("household_members").select("role,user_id"));
    expect(members).toEqual([{ role: "owner", user_id: a.id }]);
    foreignHouseholdId = must(await c.client.rpc("create_household", { p_name: "Fremd", p_type: "single" }));
  });

  it("Haushalte dürfen nicht direkt eingefügt werden", async () => {
    const { error } = await b.client.from("households").insert({ name: "Hack" });
    expect(error).not.toBeNull();
  });

  it("Szenario 3: Nutzer B tritt per Einladungscode bei", async () => {
    const [inv] = must(
      await a.client.rpc("create_invitation", { p_household: householdId, p_role: "adult" }),
    ) as { code: string; token: string }[];
    expect(inv.code).toMatch(/^[A-Z2-9]{8}$/);
    // Token wird nie im Klartext gespeichert
    const stored = must(await a.client.from("household_invitations").select("*"));
    expect(JSON.stringify(stored)).not.toContain(inv.token);

    // B darf vor dem Beitritt keine Einladungen sehen
    const { data: none } = await b.client.from("household_invitations").select("*");
    expect(none).toEqual([]);

    const joined = must(await b.client.rpc("accept_invitation", { p_code: inv.code }));
    expect(joined).toBe(householdId);

    // Einmal-Einladung ist verbraucht
    const { error } = await c.client.rpc("accept_invitation", { p_code: inv.code });
    expect(error?.message).toContain("ungültig");
  });

  it("B kann sich nicht selbst zum Admin machen", async () => {
    const { error } = await b.client
      .from("household_members")
      .update({ role: "admin" })
      .eq("household_id", householdId)
      .eq("user_id", b.id);
    expect(error).not.toBeNull();
  });

  it("Szenario 4: beide sehen den gemeinsamen Haushalt und gemeinsame Daten", async () => {
    const listId = must(
      await a.client
        .from("shopping_lists")
        .insert({ owner_id: a.id, household_id: householdId, visibility: "household", name: "Wocheneinkauf" })
        .select("id")
        .single(),
    ).id;
    const lists = must(await b.client.from("shopping_lists").select("id,name"));
    expect(lists.map((l: { id: string }) => l.id)).toContain(listId);
    const dir = must(await b.client.rpc("household_directory", { p_household: householdId })) as { user_id: string }[];
    expect(dir.map((d) => d.user_id).sort()).toEqual([a.id, b.id].sort());
  });

  it("Profile anderer Mitglieder sind nicht direkt lesbar (nur Verzeichnis)", async () => {
    const { data } = await b.client.from("profiles").select("*").eq("id", a.id);
    expect(data).toEqual([]);
  });

  it("Szenario 5: B kann private Finanzdaten von A nicht abrufen – auch nicht aggregiert", async () => {
    const acc = must(
      await a.client
        .from("accounts")
        .insert({ owner_id: a.id, name: "Privates Girokonto", opening_balance_cents: 250000 })
        .select("id")
        .single(),
    );
    must(
      await a.client
        .from("transactions")
        .insert({ owner_id: a.id, account_id: acc.id, kind: "expense", amount_cents: -4599, description: "Geheim" })
        .select("id")
        .single(),
    );
    expect(must(await b.client.from("accounts").select("id"))).toEqual([]);
    expect(must(await b.client.from("transactions").select("id"))).toEqual([]);
    expect(must(await b.client.from("account_balances").select("*"))).toEqual([]);

    // B kann nicht in A's privates Konto buchen
    const { error } = await b.client
      .from("transactions")
      .insert({ owner_id: b.id, account_id: acc.id, kind: "income", amount_cents: 100 });
    expect(error).not.toBeNull();

    // Private Daten mit household_id sind per Constraint unmöglich
    const { error: scopeErr } = await a.client
      .from("accounts")
      .insert({ owner_id: a.id, household_id: householdId, visibility: "private", name: "x" });
    expect(scopeErr).not.toBeNull();

    // Auch der Eigentümer des Haushalts sieht keine privaten Daten von B
    const bAcc = must(
      await b.client.from("accounts").insert({ owner_id: b.id, name: "B privat" }).select("id").single(),
    );
    const { data: aSees } = await a.client.from("accounts").select("id").eq("id", bAcc.id);
    expect(aSees).toEqual([]);
  });

  it("Szenario 6: A kann keine privaten Gesundheitsdaten von B abrufen", async () => {
    must(
      await b.client
        .from("health_entries")
        .insert({ owner_id: b.id, metric: "weight_kg", value: 82.4 })
        .select("id")
        .single(),
    );
    must(await b.client.from("mood_entries").insert({ owner_id: b.id, mood: 2 }).select("id").single());
    expect(must(await a.client.from("health_entries").select("*"))).toEqual([]);
    expect(must(await a.client.from("mood_entries").select("*"))).toEqual([]);
    // Fremdes owner_id beim Einfügen ist unmöglich
    const { error } = await a.client.from("health_entries").insert({ owner_id: b.id, metric: "steps", value: 10 });
    expect(error).not.toBeNull();
  });

  it("Freigabe an ausgewählte Mitglieder und Widerruf", async () => {
    const note = must(
      await a.client
        .from("notes")
        .insert({ owner_id: a.id, household_id: householdId, visibility: "members", title: "Geschenkideen" })
        .select("id")
        .single(),
    );
    expect(must(await b.client.from("notes").select("id"))).toEqual([]);
    ok(await a.client.rpc("share_resource", { p_type: "notes", p_id: note.id, p_users: [b.id] }));
    expect(must(await b.client.from("notes").select("id"))).toEqual([{ id: note.id }]);
    // B kann nicht im Namen von A freigeben
    const { error } = await b.client.rpc("share_resource", { p_type: "notes", p_id: note.id, p_users: [c.id] });
    expect(error).not.toBeNull();
    // Widerruf
    ok(await a.client.rpc("share_resource", { p_type: "notes", p_id: note.id, p_users: [] }));
    expect(must(await b.client.from("notes").select("id"))).toEqual([]);
  });

  it("Privater Termin erscheint im Haushalt nur als 'Beschäftigt'", async () => {
    const cal = must(
      await a.client.from("calendars").insert({ owner_id: a.id, name: "Privat" }).select("id").single(),
    );
    const start = new Date(Date.now() + 86400000);
    must(
      await a.client
        .from("events")
        .insert({
          calendar_id: cal.id,
          owner_id: a.id,
          title: "Therapiesitzung",
          location: "Geheim",
          starts_at: start.toISOString(),
          ends_at: new Date(start.getTime() + 3600000).toISOString(),
          show_busy_in_household: householdId,
        })
        .select("id")
        .single(),
    );
    expect(must(await b.client.from("events").select("*"))).toEqual([]);
    const slots = must(
      await b.client.rpc("household_busy_slots", {
        p_household: householdId,
        p_from: new Date().toISOString(),
        p_to: new Date(Date.now() + 7 * 86400000).toISOString(),
      }),
    ) as Record<string, unknown>[];
    expect(slots).toHaveLength(1);
    expect(JSON.stringify(slots)).not.toContain("Therapie");
    expect(JSON.stringify(slots)).not.toContain("Geheim");
    // Fremde sehen nichts
    const { data: foreign } = await c.client.rpc("household_busy_slots", {
      p_household: householdId,
      p_from: new Date().toISOString(),
      p_to: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    expect(foreign).toEqual([]);
  });

  it("Szenario 8: abgeschlossener Einkauf bucht genau einmal (Retry/Doppelklick)", async () => {
    const hhAcc = must(
      await a.client
        .from("accounts")
        .insert({ owner_id: a.id, household_id: householdId, visibility: "household", name: "Haushaltskasse", opening_balance_cents: 50000 })
        .select("id")
        .single(),
    );
    const list = must(
      await b.client
        .from("shopping_lists")
        .insert({ owner_id: b.id, household_id: householdId, visibility: "household", name: "Aldi" })
        .select("id")
        .single(),
    );
    must(
      await b.client
        .from("shopping_items")
        .insert([
          { list_id: list.id, added_by: b.id, name: "Milch", checked: true, actual_price_cents: 119 },
          { list_id: list.id, added_by: b.id, name: "Brot", checked: true, actual_price_cents: 249 },
          { list_id: list.id, added_by: b.id, name: "Käse", checked: false },
        ])
        .select("id"),
    );
    const key = `trip-${randomUUID()}`;
    const args = { p_list: list.id, p_total_cents: 8743, p_idempotency_key: key, p_account: hhAcc.id, p_store: "Aldi" };
    // parallel + wiederholt
    const results = await Promise.all([b.client.rpc("complete_shopping", args), b.client.rpc("complete_shopping", args)]);
    const again = await b.client.rpc("complete_shopping", args);
    const ids = new Set([...results.map((r) => r.data), again.data]);
    expect(ids.size).toBe(1);

    const txs = must(await a.client.from("transactions").select("amount_cents").eq("account_id", hhAcc.id));
    expect(txs).toEqual([{ amount_cents: -8743 }]);
    const bal = must(await a.client.from("account_balances").select("balance_cents").eq("account_id", hhAcc.id).single());
    expect(bal.balance_cents).toBe(50000 - 8743);
    // Nur nicht abgehakter Artikel bleibt auf der Liste
    const rest = must(await a.client.from("shopping_items").select("name").eq("list_id", list.id));
    expect(rest).toEqual([{ name: "Käse" }]);
  });

  it("Szenario 9: erwartete Einnahmen erhöhen den Kontostand vor Eingang nicht", async () => {
    const acc = must(
      await b.client.from("accounts").insert({ owner_id: b.id, name: "B Giro", opening_balance_cents: 10000 }).select("id").single(),
    );
    const ei = must(
      await b.client
        .from("expected_income")
        .insert({ owner_id: b.id, title: "Steuererstattung", income_type: "tax_refund", amount_cents: 60000, expected_on: "2027-01-15", status: "confirmed" })
        .select("id")
        .single(),
    );
    let bal = must(await b.client.from("account_balances").select("balance_cents").eq("account_id", acc.id).single());
    expect(bal.balance_cents).toBe(10000);

    // Teileingang, idempotent
    const key = `ei-${randomUUID()}`;
    await b.client.rpc("receive_expected_income", { p_id: ei.id, p_amount_cents: 20000, p_account: acc.id, p_idempotency_key: key });
    await b.client.rpc("receive_expected_income", { p_id: ei.id, p_amount_cents: 20000, p_account: acc.id, p_idempotency_key: key });
    bal = must(await b.client.from("account_balances").select("balance_cents").eq("account_id", acc.id).single());
    expect(bal.balance_cents).toBe(30000);
    const row = must(await b.client.from("expected_income").select("status,received_cents").eq("id", ei.id).single());
    expect(row).toEqual({ status: "partially_received", received_cents: 20000 });
  });

  it("Umbuchungen sind atomar und saldoneutral", async () => {
    const [x, y] = must(
      await b.client
        .from("accounts")
        .insert([
          { owner_id: b.id, name: "Tagesgeld", type: "call_money", opening_balance_cents: 0 },
          { owner_id: b.id, name: "Bar", type: "cash", opening_balance_cents: 5000 },
        ])
        .select("id"),
    ) as { id: string }[];
    must(await b.client.rpc("create_transfer", { p_from: y.id, p_to: x.id, p_amount_cents: 2000, p_idempotency_key: "t1" }));
    must(await b.client.rpc("create_transfer", { p_from: y.id, p_to: x.id, p_amount_cents: 2000, p_idempotency_key: "t1" }));
    const bals = must(await b.client.from("account_balances").select("account_id,balance_cents").in("account_id", [x.id, y.id]));
    const m = Object.fromEntries(bals.map((r: { account_id: string; balance_cents: number }) => [r.account_id, r.balance_cents]));
    expect(m[x.id]).toBe(2000);
    expect(m[y.id]).toBe(3000);
  });

  it("Szenario 11: Dashboard-Anpassungen bleiben nach erneutem Login erhalten", async () => {
    const layout = must(
      await a.client.from("dashboard_layouts").insert({ user_id: a.id, scope: "personal" }).select("id").single(),
    );
    must(
      await a.client
        .from("dashboard_widgets")
        .insert([
          { layout_id: layout.id, widget_type: "finance.balance", position: 1, size: "lg", hidden: false },
          { layout_id: layout.id, widget_type: "health.mood", position: 0, size: "sm", hidden: true },
        ])
        .select("id"),
    );
    await a.client.auth.signOut();
    const relog = await createUser("Anna2"); // separate Session prüft Isolation
    expect(must(await relog.client.from("dashboard_widgets").select("*"))).toEqual([]);
    await deleteUsers(relog);
    // A meldet sich neu an (neuer Client)
    const { createClient } = await import("@supabase/supabase-js");
    const fresh = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false },
    });
    // Passwort ist unbekannt -> Magic-Link per Admin generieren und verifizieren
    const { admin } = await import("./helpers");
    const linkRes = await admin().auth.admin.generateLink({ type: "magiclink", email: a.email });
    if (linkRes.error || !linkRes.data.properties) throw linkRes.error;
    const link = linkRes.data;
    const { error } = await fresh.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "magiclink" });
    expect(error).toBeNull();
    const widgets = must(await fresh.from("dashboard_widgets").select("widget_type,position,size,hidden").order("position"));
    expect(widgets).toEqual([
      { widget_type: "health.mood", position: 0, size: "sm", hidden: true },
      { widget_type: "finance.balance", position: 1, size: "lg", hidden: false },
    ]);
    a = { ...a, client: fresh };
  });

  it("Szenario 14: fremder Haushalt sieht auch per direktem API-Aufruf nichts", async () => {
    for (const table of ["households", "household_members", "shopping_lists", "shopping_items", "accounts", "transactions", "notes", "audit_logs", "shopping_receipts"]) {
      const { data, error } = await c.client.from(table).select("*");
      expect(error).toBeNull();
      const leaked = (data ?? []).filter((r: Record<string, unknown>) => r.household_id === householdId || r.id === householdId);
      expect(leaked, `Leck in ${table}`).toEqual([]);
    }
    const { error: inv } = await c.client.rpc("create_invitation", { p_household: householdId });
    expect(inv).not.toBeNull();
    const { data: dir } = await c.client.rpc("household_directory", { p_household: householdId });
    expect(dir).toEqual([]);
    // Fremder kann keine Daten in den Haushalt schreiben
    const { error: w } = await c.client
      .from("shopping_lists")
      .insert({ owner_id: c.id, household_id: householdId, visibility: "household", name: "x" });
    expect(w).not.toBeNull();
    expect(foreignHouseholdId).toBeTruthy();
  });

  it("Szenario 10: entfernter Nutzer verliert sofort den Zugriff", async () => {
    const before = must(await b.client.from("shopping_lists").select("id").eq("household_id", householdId));
    expect(before.length).toBeGreaterThan(0);
    ok(await a.client.rpc("remove_member", { p_household: householdId, p_user: b.id }));
    const after = must(await b.client.from("shopping_lists").select("id").eq("household_id", householdId));
    expect(after).toEqual([]);
    expect(must(await b.client.from("households").select("id").eq("id", householdId))).toEqual([]);
    const { data: items } = await b.client.from("shopping_items").select("id");
    expect(items).toEqual([]);
    // Eigene private Daten bleiben erhalten
    expect(must(await b.client.from("health_entries").select("id")).length).toBe(1);
    // Kein Schreiben mehr möglich
    const { error } = await b.client
      .from("shopping_lists")
      .insert({ owner_id: b.id, household_id: householdId, visibility: "household", name: "x" });
    expect(error).not.toBeNull();
  });

  it("Eigentümer kann nicht austreten, ohne zu übertragen", async () => {
    const { error } = await a.client.rpc("leave_household", { p_household: householdId });
    expect(error?.message).toContain("Eigentümerschaft");
  });
});
