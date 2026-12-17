"use client";
import { useEffect } from "react";
import { clearLocalData } from "@/lib/data/query-client";

/** Auf Anmelde-Seiten: Reste eines früheren Kontos vom Gerät entfernen. */
export function ClearLocalData() {
  useEffect(() => { void clearLocalData(); }, []);
  return null;
}
