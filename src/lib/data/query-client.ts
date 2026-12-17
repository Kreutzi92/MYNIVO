"use client";
import { QueryClient } from "@tanstack/react-query";
import { del, get, set } from "idb-keyval";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";

export const CACHE_KEY = "mynivo-cache-v1";

let client: QueryClient | null = null;

const make = () => new QueryClient({
    defaultOptions: {
      queries: {
        // Aus dem Cache sofort anzeigen, im Hintergrund aktualisieren
        staleTime: 30_000,
        gcTime: 1000 * 60 * 60 * 24,
        refetchOnWindowFocus: true,
        retry: 1,
      },
    },
  });

/** Im Browser ein gemeinsamer Client; auf dem Server pro Aufruf ein neuer (nie Daten zwischen Nutzern teilen). */
export function getQueryClient() {
  if (typeof window === "undefined") return make();
  client ??= make();
  return client;
}

export const persister = typeof window === "undefined" ? undefined : createAsyncStoragePersister({
  storage: { getItem: (k) => get(k), setItem: (k, v) => set(k, v), removeItem: (k) => del(k) },
  key: CACHE_KEY,
  throttleTime: 1000,
});

/** Nach jeder Änderung: alle sichtbaren Daten neu laden (nicht sichtbare gelten als veraltet). */
export function invalidateAppData() {
  void client?.invalidateQueries();
}

/** Beim Abmelden oder Kontowechsel: lokalen Datenbestand vollständig löschen. */
export async function clearLocalData() {
  client?.clear();
  try { await del(CACHE_KEY); } catch { /* IndexedDB nicht verfügbar */ }
}
