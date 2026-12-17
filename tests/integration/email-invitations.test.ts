import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { admin, createUser, deleteUsers, must, type TestUser } from "./helpers";

/** Einladung per E-Mail: unbegrenzt gültig, Beitritt erst nach bestätigter Adresse. */
describe("Einladung per E-Mail", () => {
  let anna: TestUser;
  let existing: TestUser;
  let hh: string;
  const extra: string[] = [];

  beforeAll(async () => {
    [anna, existing] = await Promise.all([createUser("Anna"), createUser("Erik")]);
    hh = must(await anna.client.rpc("create_household", { p_name: "Familie Test", p_type: "family" }));
  });
  afterAll(async () => {
    await deleteUsers(anna, existing);
    for (const id of extra) await admin().auth.admin.deleteUser(id);
  });

  const memberRole = async (userId: string) => {
    const { data } = await admin().from("household_members").select("role, status").eq("household_id", hh).eq("user_id", userId).maybeSingle();
    return data?.status === "active" ? data.role : null;
  };

  it("tritt erst nach bestätigter Adresse bei – dann automatisch, mit Haushalt und übersprungener Haushaltswahl", async () => {
    const email = `partner-${randomUUID().slice(0, 8)}@mynivo.test`;
    must(await anna.client.rpc("create_email_invitation", { p_household: hh, p_email: email.toUpperCase(), p_role: "adult" }));
    const inv = must(await anna.client.from("household_invitations").select("email, expires_at").eq("household_id", hh).eq("email", email).single());
    expect(inv.expires_at).toBe("infinity");

    // Registrierung mit fremder bzw. noch nicht bestätigter Adresse: kein Beitritt
    const { data } = await admin().auth.admin.createUser({ email, password: `Pw-${randomUUID()}`, email_confirm: false, user_metadata: { first_name: "Pia" } });
    extra.push(data.user!.id);
    expect(await memberRole(data.user!.id)).toBeNull();

    // Bestätigung → automatisch Mitglied
    await admin().auth.admin.updateUserById(data.user!.id, { email_confirm: true });
    expect(await memberRole(data.user!.id)).toBe("adult");
    const s = must(await admin().from("user_settings").select("active_household_id, onboarding_step").eq("user_id", data.user!.id).single());
    expect(s.active_household_id).toBe(hh);
    expect(s.onboarding_step).toBeGreaterThanOrEqual(5);

    // Einladung ist eingelöst und taucht nicht mehr als offen auf
    const used = must(await anna.client.from("household_invitations").select("use_count").eq("household_id", hh).eq("email", email).single());
    expect(used.use_count).toBe(1);
    // Anna bekommt eine Benachrichtigung
    const n = must(await anna.client.from("notifications").select("title").eq("type", "member.join"));
    expect(n.length).toBeGreaterThan(0);
  });

  it("nimmt ein bestehendes, bestätigtes Konto sofort auf", async () => {
    must(await anna.client.rpc("create_email_invitation", { p_household: hh, p_email: existing.email, p_role: "admin" }));
    expect(await memberRole(existing.id)).toBe("admin");
    // Erneut einladen geht nicht – schon Mitglied
    const again = await anna.client.rpc("create_email_invitation", { p_household: hh, p_email: existing.email, p_role: "adult" });
    expect(again.error?.message).toMatch(/bereits Mitglied/);
  });

  it("löst widerrufene Einladungen nicht ein und lässt nur Admins einladen", async () => {
    const email = `weg-${randomUUID().slice(0, 8)}@mynivo.test`;
    const id = must(await anna.client.rpc("create_email_invitation", { p_household: hh, p_email: email, p_role: "adult" }));
    must(await anna.client.rpc("revoke_invitation", { p_invitation: id }).then((r) => ({ ...r, data: true })));
    const { data } = await admin().auth.admin.createUser({ email, password: `Pw-${randomUUID()}`, email_confirm: true });
    extra.push(data.user!.id);
    expect(await memberRole(data.user!.id)).toBeNull();

    // Ein fremder Nutzer darf für diesen Haushalt nicht einladen
    const stranger = await createUser("Fremd");
    extra.push(stranger.id);
    const r = await stranger.client.rpc("create_email_invitation", { p_household: hh, p_email: "x@mynivo.test", p_role: "adult" });
    expect(r.error).not.toBeNull();
  });
});
