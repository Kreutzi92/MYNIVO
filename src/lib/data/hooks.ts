"use client";
import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { useDataParams } from "@/components/providers/app-data";
import { fetchFinance } from "./finance";
import { fetchDashboardData, fetchLayout } from "./dashboard";
import { fetchCalendar } from "./calendar";
import { familyOf, sharedOrMine } from "./params";

/** Bereichsschlüssel: Daten von „Mein Bereich“ und „Unsere Familie“ liegen getrennt im Cache. */
function useScopeKey() {
  const p = useDataParams();
  return { p, scope: [p.scope, familyOf(p)] as const };
}

export function useFinance() {
  const { p, scope } = useScopeKey();
  return useQuery({ queryKey: ["finance", ...scope, p.monthStartDay, p.timezone], queryFn: () => fetchFinance(createClient(), p) });
}

/** Eigene private Finanzen – im gemeinsamen Bereich getrennt unter den gemeinsamen Zahlen (Variante A). */
export function usePrivateFinance() {
  const p = useDataParams();
  const family = p.scope === "family";
  return useQuery({
    queryKey: ["finance-private", p.userId, p.monthStartDay, p.timezone],
    enabled: family,
    queryFn: () => fetchFinance(createClient(), { ...p, scope: "me" }),
  });
}

export function useDashboardLayout() {
  const { p, scope } = useScopeKey();
  return useQuery({ queryKey: ["dashboard-layout", ...scope, p.enabledModules.join()], queryFn: () => fetchLayout(createClient(), p) });
}

/** Gesundheitswerte getrennt und nur im Speicher – nie in IndexedDB auf dem Gerät. */
export function useDashboardData(types: string[]) {
  const { p, scope } = useScopeKey();
  const main = types.filter((t) => !t.startsWith("health."));
  const health = types.filter((t) => t.startsWith("health."));
  const enabled = types.length > 0;
  const a = useQuery({ queryKey: ["dashboard", ...scope, main.join()], queryFn: () => fetchDashboardData(createClient(), p, main), enabled });
  const h = useQuery({
    queryKey: ["dashboard-health", ...scope, health.join()], queryFn: () => fetchDashboardData(createClient(), p, health),
    enabled: enabled && health.length > 0, meta: { persist: false },
  });
  const data = a.data && (health.length === 0 || h.data) ? { ...a.data, health: h.data?.health ?? [], moods: h.data?.moods ?? [] } : undefined;
  return { data, isError: a.isError || h.isError };
}

export function useCalendar(from: string, to: string, includeMine: boolean) {
  const { p, scope } = useScopeKey();
  return useQuery({
    queryKey: ["calendar", ...scope, from, to, includeMine],
    queryFn: () => fetchCalendar(createClient(), p, new Date(from), new Date(to), { includeMine }),
    placeholderData: (prev) => prev,
  });
}

export function useShoppingLists() {
  const { p, scope } = useScopeKey();
  const fam = familyOf(p);
  return useQuery({
    queryKey: ["shopping-lists", ...scope],
    queryFn: async () => {
      let q = createClient().from("shopping_lists")
        .select("id, name, store, budget_cents, archived, household_id, shopping_items(id, checked, est_price_cents, actual_price_cents)");
      q = fam ? q.or(sharedOrMine(fam)) : q.is("household_id", null).eq("owner_id", p.userId);
      const { data, error } = await q.order("archived").order("position").order("created_at");
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Mitglieder des aktiven Haushalts (für Avatare in der Übersicht). */
export function useHouseholdMembers() {
  const p = useDataParams();
  return useQuery({
    queryKey: ["household-members", p.householdId],
    enabled: !!p.householdId,
    queryFn: async () => {
      const { data, error } = await createClient().rpc("household_directory", { p_household: p.householdId! });
      if (error) throw error;
      return (data ?? []).map((m) => ({ id: m.user_id, name: m.first_name || m.display_name || "Mitglied", color: m.color }));
    },
  });
}

/** Fortschritt „Startet zusammen“: was im Haushalt schon eingerichtet ist (nur Zählungen). */
export function useHouseholdStart() {
  const p = useDataParams();
  const hh = p.householdId;
  return useQuery({
    queryKey: ["household-start", hh],
    enabled: !!hh,
    queryFn: async () => {
      const sb = createClient();
      const head = { count: "exact" as const, head: true };
      const [accounts, budgets, items, events] = await Promise.all([
        sb.from("accounts").select("id", head).eq("household_id", hh!),
        sb.from("budgets").select("id", head).eq("household_id", hh!),
        sb.from("shopping_items").select("id, shopping_lists!inner(household_id)", head).eq("shopping_lists.household_id", hh!),
        sb.from("events").select("id, calendars!inner(household_id)", head).eq("calendars.household_id", hh!),
      ]);
      return { accounts: accounts.count ?? 0, budgets: budgets.count ?? 0, items: items.count ?? 0, events: events.count ?? 0 };
    },
  });
}
