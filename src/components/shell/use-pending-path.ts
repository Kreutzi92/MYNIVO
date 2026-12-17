"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";

/**
 * Markiert den angetippten Navigationspunkt sofort als aktiv, noch bevor die
 * Zielseite geladen ist. Sobald sich der Pfad ändert, gilt wieder der echte Pfad.
 */
export function usePendingPath() {
  const path = usePathname();
  const [pending, setPending] = useState<{ from: string; to: string } | null>(null);
  const effective = pending && pending.from === path ? pending.to : path;
  const mark = (to: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    setPending({ from: path, to });
  };
  return [effective, mark] as const;
}
