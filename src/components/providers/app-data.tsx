"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createClient } from "@/lib/supabase/client";
import { syncPush } from "@/lib/push/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { getQueryClient, invalidateAppData, persister } from "@/lib/data/query-client";
import type { DataParams } from "@/lib/data/params";

const ParamsContext = createContext<DataParams | null>(null);

export function useDataParams() {
  const p = useContext(ParamsContext);
  if (!p) throw new Error("useDataParams außerhalb von AppDataProvider");
  return p;
}

/** Tabellen, deren Änderungen (auch von anderen Haushaltsmitgliedern) den lokalen Bestand auffrischen. */
const LIVE_TABLES = [
  "transactions", "accounts", "budgets", "recurring_transactions", "expected_income", "savings_goals", "debts",
  "events", "tasks", "shopping_lists", "shopping_items", "meal_plans",
] as const;

/**
 * Local-first Datenschicht: Abfragen laufen im Browser direkt gegen Supabase (RLS),
 * Ergebnisse liegen im Speicher und in IndexedDB. Gesundheitsdaten werden nie auf dem
 * Gerät gespeichert (meta.persist = false). Der Cache ist an den Nutzer gebunden (buster).
 */
export function AppDataProvider({ params, children }: { params: DataParams; children: React.ReactNode }) {
  const [qc] = useState(getQueryClient);

  useEffect(() => {
    const sb = createClient();
    let t: ReturnType<typeof setTimeout> | undefined;
    const bump = () => { clearTimeout(t); t = setTimeout(invalidateAppData, 250); };
    const stop = subscribeAuthed(sb, () => {
      const ch = sb.channel(`app-data:${params.userId}`);
      for (const table of LIVE_TABLES) ch.on("postgres_changes", { event: "*", schema: "public", table }, bump);
      return ch;
    });
    return () => { clearTimeout(t); stop(); };
  }, [params.userId]);

  // Push: Worker aktuell halten und das Gerät dem angemeldeten Konto zuordnen (falls schon erlaubt)
  useEffect(() => { syncPush().catch(() => {}); }, [params.userId]);

  // Erinnerungen (Kündigungsfristen, HU, Fälligkeiten …) einmal am Tag erzeugen – nicht erst, wenn jemand die Glocke öffnet
  useEffect(() => {
    const key = `mynivo-reminders:${params.userId}`;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: params.timezone }).format(new Date());
    try { if (localStorage.getItem(key) === today) return; } catch { return; }
    const t = setTimeout(async () => {
      const { error } = await createClient().rpc("generate_my_reminders");
      if (error) return;
      try { localStorage.setItem(key, today); } catch {}
      invalidateAppData();
    }, 2500);
    return () => clearTimeout(t);
  }, [params.userId, params.timezone]);

  const content = <ParamsContext.Provider value={params}>{children}</ParamsContext.Provider>;
  if (!persister) return <QueryClientProvider client={qc}>{content}</QueryClientProvider>;
  return (
    <PersistQueryClientProvider
      client={qc}
      persistOptions={{
        persister,
        buster: params.userId,
        maxAge: 1000 * 60 * 60 * 24 * 7,
        dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" && q.meta?.persist !== false },
      }}
      // Gespeicherter Stand erscheint sofort; was sich inzwischen geändert hat (z. B. vom Partner), wird direkt nachgeladen.
      onSuccess={invalidateAppData}>
      {content}
    </PersistQueryClientProvider>
  );
}
