"use client";
import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { applyAccent } from "@/lib/accents";

/** Überträgt gespeicherte Darstellungs-Einstellungen (Konto) auf dieses Gerät. */
export function MotionPrefs({ reduced, theme, accent }: { reduced: boolean; theme?: string; accent?: string }) {
  const { setTheme } = useTheme();
  const applied = useRef<string | null>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduced);
  }, [reduced]);
  useEffect(() => {
    // Nur reagieren, wenn sich der gespeicherte Wert ändert – lokale Umschaltung bleibt sonst bestehen.
    if (theme && applied.current !== theme) { applied.current = theme; setTheme(theme); }
  }, [theme, setTheme]);
  // Akzentfarbe aus dem Konto übernehmen – so gilt sie auf jedem Gerät
  useEffect(() => { if (accent) applyAccent(accent); }, [accent]);
  return null;
}
