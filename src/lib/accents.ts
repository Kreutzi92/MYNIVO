/** Akzentfarben des Glas-/Neon-Designs. Die Farbwerte stehen in globals.css. */
export const ACCENTS = [
  { key: "violett", label: "Neon-Violett", light: "#7c3aed", dark: "#b18cff", second: "#ec4899" },
  { key: "magenta", label: "Magenta", light: "#be185d", dark: "#ff4fc8", second: "#8b5cf6" },
  { key: "cyan", label: "Cyan", light: "#0e7490", dark: "#2de2ff", second: "#6366f1" },
  { key: "mint", label: "Mint", light: "#047857", dark: "#3dffb4", second: "#06b6d4" },
  { key: "lime", label: "Lime", light: "#4d7c0f", dark: "#c8ff4d", second: "#14b8a6" },
  { key: "sunset", label: "Sunset", light: "#c2410c", dark: "#ff8f4a", second: "#ec4899" },
  { key: "koralle", label: "Koralle", light: "#be123c", dark: "#ff6b81", second: "#f59e0b" },
  { key: "blau", label: "Ozeanblau", light: "#2563eb", dark: "#5c9dff", second: "#22d3ee" },
] as const;

export type Accent = (typeof ACCENTS)[number]["key"];
export const ACCENT_KEYS = ACCENTS.map((a) => a.key) as [Accent, ...Accent[]];
export const ACCENT_STORAGE = "mynivo-accent";

/** Setzt die Akzentfarbe sofort und merkt sie für den nächsten Start (vor dem ersten Zeichnen). */
export function applyAccent(accent: string) {
  if (!ACCENT_KEYS.includes(accent as Accent)) return;
  document.documentElement.dataset.accent = accent;
  try { localStorage.setItem(ACCENT_STORAGE, accent); } catch { /* privater Modus */ }
}

/** Läuft im <head> vor dem ersten Zeichnen – verhindert ein Aufblitzen der Standardfarbe. */
export const ACCENT_BOOT_SCRIPT = `try{var a=localStorage.getItem(${JSON.stringify(ACCENT_STORAGE)});if(a&&/^[a-z]+$/.test(a))document.documentElement.dataset.accent=a}catch(e){}`;
