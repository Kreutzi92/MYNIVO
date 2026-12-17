import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Scope = "me" | "family";
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Settings = Database["public"]["Tables"]["user_settings"]["Row"];
export type Role = Database["public"]["Enums"]["member_role"];
export type Membership = {
  household_id: string;
  role: Role;
  color: string;
  household: { id: string; name: string; type: Database["public"]["Enums"]["household_type"]; finance_model: Database["public"]["Enums"]["finance_model"] };
};

export const ROLE_LEVEL: Record<Role, number> = { owner: 5, admin: 4, adult: 3, teen: 2, child: 1, guest: 0 };
export const ROLE_LABEL: Record<Role, string> = {
  owner: "Eigentümer", admin: "Administrator", adult: "Erwachsener", teen: "Jugendlicher", child: "Kind", guest: "Gast",
};

export type SessionUser = { id: string; email: string | undefined; app_metadata: Record<string, unknown>; session_id: string | null };

/**
 * Validierter Nutzer – pro Anfrage einmal. getClaims prüft die Signatur des JWT
 * (bei asymmetrischen Schlüsseln lokal über die gecachten JWKS, sonst beim Auth-Server)
 * und spart damit pro Seitenaufruf einen Netzwerk-Roundtrip gegenüber getUser().
 * Die Datenbank prüft das Token unabhängig davon bei jeder Abfrage (RLS).
 */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const c = data?.claims;
  if (error || !c?.sub) return null;
  return {
    id: c.sub,
    email: typeof c.email === "string" ? c.email : undefined,
    app_metadata: (c.app_metadata ?? {}) as Record<string, unknown>,
    session_id: typeof c.session_id === "string" ? c.session_id : null,
  };
});

export async function requireUser() {
  const user = await getUser();
  if (!user) redirect("/anmelden");
  return user;
}

export const getAppContext = cache(async () => {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: settings }, { data: memberships }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase.from("user_settings").select("*").eq("user_id", user.id).single(),
    supabase
      .from("household_members")
      .select("household_id, role, color, household:households(id, name, type, finance_model)")
      .eq("user_id", user.id)
      .eq("status", "active"),
  ]);
  if (!profile || !settings) redirect("/anmelden");
  const ms = (memberships ?? []) as unknown as Membership[];
  const active = ms.find((m) => m.household_id === settings.active_household_id) ?? ms[0] ?? null;
  // Ein gemeinsamer Bereich: Wer in einem Haushalt ist, sieht immer „gemeinsam + eigenes Privates“.
  const scope: Scope = active ? "family" : "me";
  return {
    supabase,
    user,
    profile,
    settings,
    memberships: ms,
    household: active,
    householdId: active?.household_id ?? null,
    role: active?.role ?? null,
    level: active ? ROLE_LEVEL[active.role] : -1,
    scope,
    displayName: profile.display_name || profile.first_name || user.email?.split("@")[0] || "",
  };
});

export type AppContext = Awaited<ReturnType<typeof getAppContext>>;

/** Filter für teilbare Tabellen je nach Bereich. */
/**
 * Filter für teilbare Tabellen: Haushaltsdaten + eigene private Daten (🔒).
 * Private Zeilen (household_id IS NULL) liefert die Datenbank ohnehin nur ihrer Besitzerin (RLS).
 */
export function scopeFilter<Q extends { is: (c: string, v: null) => Q; or: (f: string) => Q }>(
  q: Q, ctx: Pick<AppContext, "scope" | "householdId" | "user">,
): Q {
  if (ctx.scope === "family" && ctx.householdId) return q.or(sharedOrMine(ctx.householdId));
  return q.is("household_id", null);
}

/** PostgREST-Filter „gemeinsam im Haushalt ODER privat (nur eigene, per RLS)“. */
export const sharedOrMine = (householdId: string) => `household_id.eq.${householdId},household_id.is.null`;

/** Sichtbarkeitsfelder für neue Datensätze im aktuellen Bereich. */
export function ownership(ctx: Pick<AppContext, "scope" | "householdId" | "user">, visibility?: "household" | "members" | "private") {
  if (ctx.scope === "family" && ctx.householdId && visibility !== "private") {
    return { owner_id: ctx.user.id, household_id: ctx.householdId, visibility: visibility ?? ("household" as const) };
  }
  return { owner_id: ctx.user.id, household_id: null, visibility: "private" as const };
}

/** Serialisierbare Parameter für die gemeinsamen Datenlader (Server & Browser). */
export function dataParams(ctx: AppContext): import("@/lib/data/params").DataParams {
  return {
    userId: ctx.user.id,
    scope: ctx.scope,
    householdId: ctx.householdId,
    level: ctx.level,
    timezone: ctx.settings.timezone,
    weekStart: ctx.settings.week_start,
    monthStartDay: ctx.settings.finance_month_start_day,
    federalState: ctx.settings.federal_state ?? "NW",
    enabledModules: ctx.settings.enabled_modules,
    firstName: ctx.profile.first_name,
    householdName: ctx.household?.household.name ?? null,
  };
}
