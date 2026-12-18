"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { z } from "zod";
import { ACCENT_KEYS } from "@/lib/accents";
import { getAppContext } from "@/lib/server/context";
import { createAdminClient } from "@/lib/supabase/admin";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zBool, zDateOptional, zPassword, zUuid } from "@/lib/validation";
import { MODULE_LABELS } from "@/lib/nav";

const ok = (message?: string): ActionResult => { revalidatePath("/", "layout"); return { ok: true, message }; };
const ROLES = ["admin", "adult", "teen", "child", "guest"] as const;

// ---------------------------------------------------------------------------
// Profil
// ---------------------------------------------------------------------------
export async function updateProfile(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    first_name: z.string().trim().min(1, "Vorname fehlt.").max(80),
    last_name: z.string().trim().max(80).default(""),
    display_name: z.string().trim().max(80).optional(),
    birthday: zDateOptional,
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("profiles").update({ ...p.data, display_name: p.data.display_name || null }).eq("id", ctx.user.id);
  if (error) return dbError(error);
  // Farbe auch in allen Haushalten übernehmen (Kalender, Avatare)
  await ctx.supabase.from("household_members").update({ color: p.data.color }).eq("user_id", ctx.user.id);
  return ok("Profil gespeichert.");
}

/** Avatar liegt privat im Bucket „avatars“; Pfad wird im Profil gespeichert. */
export async function setAvatar(path: string | null): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (path && !new RegExp(`^${ctx.user.id}/[0-9a-f-]{36}\\.(png|jpg|webp)$`).test(path)) return { ok: false, error: "Ungültiger Pfad" };
  const old = ctx.profile.avatar_path;
  const { error } = await ctx.supabase.from("profiles").update({ avatar_path: path }).eq("id", ctx.user.id);
  if (error) return dbError(error);
  if (old && old !== path) await ctx.supabase.storage.from("avatars").remove([old]);
  return ok(path ? "Profilbild aktualisiert." : "Profilbild entfernt.");
}

export async function changeEmail(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ email: z.string().trim().toLowerCase().email("Ungültige E-Mail-Adresse.") }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.auth.updateUser({ email: p.data.email });
  if (error) return { ok: false, error: error.message.includes("already") ? "Diese E-Mail-Adresse wird bereits verwendet." : "E-Mail konnte nicht geändert werden." };
  return { ok: true, message: "Bitte bestätige die Änderung über den Link in beiden Postfächern." };
}

// ---------------------------------------------------------------------------
// Sicherheit
// ---------------------------------------------------------------------------
export async function changePassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ current: z.string().min(1, "Aktuelles Passwort fehlt."), password: zPassword, confirm: z.string() })
    .refine((d) => d.password === d.confirm, { path: ["confirm"], message: "Passwörter stimmen nicht überein." })
    .refine((d) => d.password !== d.current, { path: ["password"], message: "Das neue Passwort muss sich unterscheiden." }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { data: allowed } = await ctx.supabase.rpc("check_rate_limit", { p_key: "password-change", p_max: 5, p_window_seconds: 900 });
  if (allowed === false) return { ok: false, error: "Zu viele Versuche. Bitte warte 15 Minuten." };
  // Aktuelles Passwort prüfen (erneute Anmeldung)
  const { error: re } = await ctx.supabase.auth.signInWithPassword({ email: ctx.user.email!, password: p.data.current });
  if (re) return { ok: false, error: "Aktuelles Passwort ist falsch.", fieldErrors: { current: ["Aktuelles Passwort ist falsch."] } };
  const { error } = await ctx.supabase.auth.updateUser({ password: p.data.password });
  if (error) return { ok: false, error: error.message.includes("weak") ? "Passwort ist zu schwach." : "Passwort konnte nicht geändert werden." };
  return { ok: true, message: "Passwort geändert." };
}

export async function revokeSession(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("revoke_session", { p_session: zUuid.parse(id) });
  return error ? dbError(error) : ok("Sitzung abgemeldet.");
}

export async function signOutOthers(): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.auth.signOut({ scope: "others" });
  return error ? { ok: false, error: "Abmelden fehlgeschlagen." } : ok("Alle anderen Geräte wurden abgemeldet.");
}

// ---------------------------------------------------------------------------
// Darstellung & Region
// ---------------------------------------------------------------------------
export async function savePreferences(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    theme: z.enum(["system", "light", "dark"]),
    accent: z.enum(ACCENT_KEYS),
    reduced_motion: zBool,
    week_start: z.coerce.number().int().min(0).max(6),
    federal_state: z.enum(["BW", "BY", "BE", "BB", "HB", "HH", "HE", "MV", "NI", "NW", "RP", "SL", "SN", "ST", "SH", "TH"]),
    finance_month_start_day: z.coerce.number().int().min(1).max(28),
    timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("de-DE", { timeZone: tz }); return true; } catch { return false; } }, "Unbekannte Zeitzone."),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("user_settings").update({ ...p.data, reduced_motion: !!p.data.reduced_motion }).eq("user_id", ctx.user.id);
  return error ? dbError(error) : ok("Einstellungen gespeichert.");
}

export async function saveModulesAndOrder(enabled: string[], order: string[]): Promise<ActionResult> {
  const allowed = Object.keys(MODULE_LABELS);
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("user_settings").update({
    enabled_modules: enabled.filter((m) => allowed.includes(m)),
    nav_order: order.filter((m) => allowed.includes(m)),
  }).eq("user_id", ctx.user.id);
  return error ? dbError(error) : ok("Navigation gespeichert.");
}

const PREF_KEYS = ["budget", "tasks", "events", "household", "health", "documents", "vehicles",
  "act_events", "act_tasks", "act_shopping", "act_finance", "act_documents"] as const;
export async function saveNotificationPrefs(prefs: Record<string, boolean>): Promise<ActionResult> {
  const clean = Object.fromEntries(PREF_KEYS.map((k) => [k, prefs[k] !== false]));
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("user_settings").update({ notification_prefs: clean }).eq("user_id", ctx.user.id);
  return error ? dbError(error) : ok("Gespeichert.");
}

/** Test-Push an die eigenen Geräte – geht denselben Weg wie jede echte Benachrichtigung (DB → Trigger → Push). */
export async function sendTestPush(): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { count } = await ctx.supabase.from("push_subscriptions").select("id", { count: "exact", head: true });
  if (!count) return { ok: false, error: "Auf diesem Konto ist noch kein Gerät für Push angemeldet." };
  const { error } = await ctx.supabase.from("notifications").insert({
    user_id: ctx.user.id, type: "system.test", title: "Push funktioniert 🎉", body: "So erfährst du, wenn deine Familie etwas einträgt.", link: "/einstellungen/benachrichtigungen",
  });
  return error ? dbError(error) : ok(`Test an ${count} Gerät${count === 1 ? "" : "e"} geschickt.`);
}

export async function setAiConsent(consent: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("user_settings").update({ ai_consent: consent, ai_consent_at: consent ? new Date().toISOString() : null }).eq("user_id", ctx.user.id);
  return error ? dbError(error) : ok(consent ? "MYNIVO AI ist aktiviert." : "Einwilligung widerrufen.");
}

// ---------------------------------------------------------------------------
// Haushalt
// ---------------------------------------------------------------------------
export async function createHousehold(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    name: z.string().trim().min(1, "Name fehlt.").max(80),
    type: z.enum(["couple", "family", "flatshare", "patchwork"]),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { data, error } = await ctx.supabase.rpc("create_household", { p_name: p.data.name, p_type: p.data.type });
  if (error) return dbError(error);
  await Promise.all([
    ctx.supabase.from("calendars").insert({ owner_id: ctx.user.id, household_id: data, visibility: "household", name: "Familienkalender", is_default: true }),
    ctx.supabase.from("shopping_lists").insert({ owner_id: ctx.user.id, household_id: data, visibility: "household", name: "Einkaufsliste" }),
    ctx.supabase.from("user_settings").update({ active_household_id: data }).eq("user_id", ctx.user.id),
  ]);
  return ok("Haushalt angelegt. Lade jetzt Mitglieder ein.");
}

export async function joinHousehold(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ code: z.string().transform((v) => v.trim().toUpperCase().replace(/[\s-]/g, "")).pipe(z.string().regex(/^[A-Z2-9]{8}$/, "Der Code hat 8 Zeichen.")) }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { data: allowed } = await ctx.supabase.rpc("check_rate_limit", { p_key: "join-household", p_max: 10, p_window_seconds: 3600 });
  if (allowed === false) return { ok: false, error: "Zu viele Versuche. Bitte später erneut probieren." };
  const { data, error } = await ctx.supabase.rpc("accept_invitation", { p_code: p.data.code });
  if (error) return dbError(error);
  await ctx.supabase.from("user_settings").update({ active_household_id: data }).eq("user_id", ctx.user.id);
  return ok("Willkommen im Haushalt!");
}

export async function createInvite(householdId: string, role: string, ttlHours: number, maxUses: number): Promise<ActionResult<{ code: string; token: string; expires_at: string }>> {
  const p = z.object({ h: zUuid, role: z.enum(ROLES), ttl: z.number().int().min(1).max(720), uses: z.number().int().min(1).max(20) }).safeParse({ h: householdId, role, ttl: ttlHours, uses: maxUses });
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const ctx = await getAppContext();
  const { data, error } = await ctx.supabase.rpc("create_invitation", { p_household: p.data.h, p_role: p.data.role, p_ttl_hours: p.data.ttl, p_max_uses: p.data.uses });
  if (error) return dbError(error);
  revalidatePath("/einstellungen/haushalt");
  const row = data![0];
  return { ok: true, data: { code: row.code, token: row.token, expires_at: row.expires_at } };
}

/** Einladung an eine E-Mail-Adresse – gilt unbegrenzt, bis sie widerrufen oder eingelöst ist. */
export async function createEmailInvite(householdId: string, email: string, role: string): Promise<ActionResult> {
  const p = z.object({ h: zUuid, email: z.string().trim().toLowerCase().email("Bitte gib eine gültige E-Mail-Adresse ein."), role: z.enum(ROLES) })
    .safeParse({ h: householdId, email, role });
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Ungültige Eingabe" };
  const ctx = await getAppContext();
  if (p.data.email === ctx.user.email?.toLowerCase()) return { ok: false, error: "Das ist deine eigene Adresse." };
  const { error } = await ctx.supabase.rpc("create_email_invitation", { p_household: p.data.h, p_email: p.data.email, p_role: p.data.role });
  if (error) return dbError(error);
  revalidatePath("/einstellungen/haushalt");
  return ok(`Einladung für ${p.data.email} angelegt.`);
}

export async function revokeInvite(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("revoke_invitation", { p_invitation: zUuid.parse(id) });
  return error ? dbError(error) : ok("Einladung widerrufen.");
}

export async function changeRole(householdId: string, userId: string, role: string): Promise<ActionResult> {
  const p = z.object({ h: zUuid, u: zUuid, role: z.enum(ROLES) }).safeParse({ h: householdId, u: userId, role });
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("change_member_role", { p_household: p.data.h, p_user: p.data.u, p_role: p.data.role });
  return error ? dbError(error) : ok("Rolle geändert.");
}

export async function removeMember(householdId: string, userId: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("remove_member", { p_household: zUuid.parse(householdId), p_user: zUuid.parse(userId) });
  return error ? dbError(error) : ok("Mitglied entfernt.");
}

export async function leaveHousehold(householdId: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("leave_household", { p_household: zUuid.parse(householdId) });
  if (error) return dbError(error);
  (await cookies()).set("mynivo-scope", "me", { path: "/", sameSite: "lax" });
  return ok("Du hast den Haushalt verlassen.");
}

export async function transferOwnership(householdId: string, userId: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("transfer_ownership", { p_household: zUuid.parse(householdId), p_new_owner: zUuid.parse(userId) });
  return error ? dbError(error) : ok("Eigentümerschaft übertragen.");
}

export async function renameHousehold(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ id: zUuid, name: z.string().trim().min(1, "Name fehlt.").max(80) }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("households").update({ name: p.data.name }).eq("id", p.data.id);
  return error ? dbError(error) : ok("Umbenannt.");
}

export async function deleteHousehold(householdId: string, confirmName: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("delete_household", { p_household: zUuid.parse(householdId), p_confirm_name: confirmName });
  if (error) return dbError(error);
  (await cookies()).set("mynivo-scope", "me", { path: "/", sameSite: "lax" });
  return ok("Haushalt gelöscht.");
}

// ---------------------------------------------------------------------------
// Konto löschen
// ---------------------------------------------------------------------------
export async function deleteAccount(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ confirm: z.literal("LÖSCHEN", { message: "Bitte tippe LÖSCHEN zur Bestätigung." }), password: z.string().min(1, "Passwort fehlt.") }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { error: re } = await ctx.supabase.auth.signInWithPassword({ email: ctx.user.email!, password: p.data.password });
  if (re) return { ok: false, error: "Passwort ist falsch.", fieldErrors: { password: ["Passwort ist falsch."] } };
  // 1) Haushalte klären, geteilte Inhalte übertragen (RLS-geschützt, als Nutzer)
  const { error: pe } = await ctx.supabase.rpc("prepare_account_deletion");
  if (pe) return dbError(pe);
  // 2) Eigene Dateien entfernen, außer solche, die an den Haushalt übergegangen sind
  const admin = createAdminClient();
  const { data: kept } = await admin.from("documents").select("storage_path").like("storage_path", `${ctx.user.id}/%`).neq("owner_id", ctx.user.id);
  const keep = new Set((kept ?? []).map((d) => d.storage_path));
  for (const bucket of ["documents", "avatars"] as const) {
    const { data: files } = await admin.storage.from(bucket).list(ctx.user.id, { limit: 1000 });
    const remove = (files ?? []).map((f) => `${ctx.user.id}/${f.name}`).filter((x) => !keep.has(x));
    if (remove.length) await admin.storage.from(bucket).remove(remove);
  }
  // 3) Konto löschen – alle privaten Daten fallen per ON DELETE CASCADE weg
  const { error } = await admin.auth.admin.deleteUser(ctx.user.id);
  if (error) return { ok: false, error: "Konto konnte nicht gelöscht werden. Bitte versuche es erneut." };
  await ctx.supabase.auth.signOut();
  (await cookies()).delete("mynivo-scope");
  redirect("/anmelden?geloescht=1");
}
