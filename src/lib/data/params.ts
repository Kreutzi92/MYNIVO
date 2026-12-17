import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** Supabase-Client – im Browser wie auf dem Server. Zugriffsrechte setzt immer die Datenbank (RLS) durch. */
export type DB = SupabaseClient<Database>;

/**
 * Alles, was die Datenlader über den Nutzer wissen müssen. Bewusst serialisierbar,
 * damit dieselben Lader auf dem Server und im Browser (local-first) laufen.
 */
export type DataParams = {
  userId: string;
  scope: "me" | "family";
  householdId: string | null;
  level: number;
  timezone: string;
  weekStart: number;
  monthStartDay: number;
  federalState: string;
  enabledModules: string[];
  /** Nur zur Anzeige (Begrüßung, Bereichs-Badge) */
  firstName: string;
  householdName: string | null;
};

/** Haushalts-ID nur im Bereich „Unsere Familie“ – sonst ausschließlich private Daten. */
export const familyOf = (p: DataParams) => (p.scope === "family" && p.householdId ? p.householdId : null);

/** PostgREST-Filter „gemeinsam im Haushalt ODER eigene private Daten“ (privat liefert RLS nur der Besitzerin). */
export const sharedOrMine = (householdId: string) => `household_id.eq.${householdId},household_id.is.null`;
