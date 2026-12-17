import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Nur relative, eigene Pfade zulassen (Schutz vor Open Redirect, inkl. „/\evil.com“). */
export function safeRedirect(next: unknown, fallback = "/uebersicht") {
  return typeof next === "string" && /^\/(?![/\\])/.test(next) && !/[\\\s]/.test(next) ? next : fallback;
}
