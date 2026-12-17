import "server-only";
import { z } from "zod";

export type ActionResult<T = unknown> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

/** Übersetzt Datenbankfehler in verständliche deutsche Meldungen ohne interne Details. */
export function dbError(e: { message?: string; code?: string } | null | undefined): ActionResult<never> {
  if (!e) return { ok: false, error: "Unbekannter Fehler." };
  if (e.code === "42501" || /row-level security/i.test(e.message ?? "")) {
    return { ok: false, error: "Dafür fehlt dir die Berechtigung." };
  }
  if (e.code === "23505") return { ok: false, error: "Dieser Eintrag existiert bereits." };
  if (e.code === "23514") return { ok: false, error: "Die Eingabe ist ungültig." };
  // Eigene, deutschsprachige Exceptions aus den DB-Funktionen durchreichen
  if (e.code === "P0001" || e.code === "P0002") return { ok: false, error: e.message ?? "Fehler" };
  console.error("[db]", e.code);
  return { ok: false, error: "Das hat nicht geklappt. Bitte versuche es erneut." };
}

export function parseForm<S extends z.ZodType>(schema: S, input: unknown):
  { ok: true; data: z.infer<S> } | { ok: false; error: string; fieldErrors: Record<string, string[]> } {
  const r = schema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of r.error.issues) {
    const k = issue.path.join(".") || "_";
    (fieldErrors[k] ??= []).push(issue.message);
  }
  return { ok: false, error: r.error.issues[0]?.message ?? "Ungültige Eingabe", fieldErrors };
}

export function formToObject(fd: FormData) {
  const o: Record<string, FormDataEntryValue | FormDataEntryValue[]> = {};
  for (const [k, v] of fd.entries()) {
    if (k.startsWith("$ACTION")) continue;
    if (k in o) o[k] = ([] as FormDataEntryValue[]).concat(o[k] as FormDataEntryValue, v);
    else o[k] = v;
  }
  return o;
}
