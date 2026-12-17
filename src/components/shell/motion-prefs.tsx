"use client";
import { useEffect, useRef } from "react";
import { useTheme } from "next-themes";

/** Überträgt gespeicherte Darstellungs-Einstellungen (Konto) auf dieses Gerät. */
export function MotionPrefs({ reduced, theme }: { reduced: boolean; theme?: string }) {
  const { setTheme } = useTheme();
  const applied = useRef<string | null>(null);
  useEffect(() => {
    document.documentElement.classList.toggle("reduce-motion", reduced);
  }, [reduced]);
  useEffect(() => {
    // Nur reagieren, wenn sich der gespeicherte Wert ändert – lokale Umschaltung bleibt sonst bestehen.
    if (theme && applied.current !== theme) { applied.current = theme; setTheme(theme); }
  }, [theme, setTheme]);
  return null;
}
