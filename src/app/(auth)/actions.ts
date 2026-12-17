"use server";
import { redirect } from "next/navigation";
import { safeRedirect } from "@/lib/utils";
import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zPassword } from "@/lib/validation";
import { inviteTokenFromPath } from "@/lib/invite-memory";

async function origin() {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
}

/** Nach der Registrierung nur zu einer Einladung weiterleiten, sonst ins Onboarding. */
function afterSignUp(next: unknown) {
  const n = safeRedirect(next);
  return /^\/einladung\/[A-Za-z0-9_-]+$/.test(n) ? n : "/onboarding";
}

function safeNext(next: unknown) {
  return safeRedirect(next);
}

const signInSchema = z.object({
  email: z.string().trim().toLowerCase().email("Bitte gib eine gültige E-Mail-Adresse ein."),
  password: z.string().min(1, "Bitte gib dein Passwort ein."),
  next: z.string().optional(),
});

export async function signIn(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(signInSchema, formToObject(fd));
  if (!p.ok) return p;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: p.data.email, password: p.data.password });
  if (error) {
    if (error.code === "email_not_confirmed") return { ok: false, error: "Bitte bestätige zuerst deine E-Mail-Adresse." };
    if (error.status === 429) return { ok: false, error: "Zu viele Versuche. Bitte warte einen Moment." };
    return { ok: false, error: "E-Mail oder Passwort ist nicht korrekt." };
  }
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    redirect(`/auth/mfa?weiter=${encodeURIComponent(safeNext(p.data.next))}`);
  }
  redirect(safeNext(p.data.next));
}

const signUpSchema = z.object({
  first_name: z.string().trim().min(1, "Wie dürfen wir dich nennen?").max(80),
  email: z.string().trim().toLowerCase().email("Bitte gib eine gültige E-Mail-Adresse ein."),
  password: zPassword,
  consent: z.literal("on", { message: "Bitte stimme der Datenschutzerklärung zu." }),
  next: z.string().optional(),
});

export async function signUp(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(signUpSchema, formToObject(fd));
  if (!p.ok) return p;
  const supabase = await createClient();
  const target = afterSignUp(p.data.next);
  const invite = inviteTokenFromPath(target);
  const { error } = await supabase.auth.signUp({
    email: p.data.email,
    password: p.data.password,
    options: {
      data: { first_name: p.data.first_name, privacy_consent_at: new Date().toISOString(), ...(invite ? { invite_token: invite } : {}) },
      // Über einen Einladungslink gekommen? Nach der Bestätigung direkt dorthin zurück.
      emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(target)}`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { ok: false, error: "Das Passwort ist zu schwach." };
    if (error.status === 429) return { ok: false, error: "Zu viele Anfragen. Bitte versuche es später erneut." };
    return { ok: false, error: "Registrierung nicht möglich. Bitte prüfe deine Angaben." };
  }
  // Bewusst identische Antwort, auch wenn die Adresse bereits existiert (keine Konto-Enumeration)
  return { ok: true, message: "Fast geschafft! Wir haben dir eine E-Mail zur Bestätigung geschickt." };
}

export async function forgotPassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ email: z.string().trim().toLowerCase().email("Ungültige E-Mail-Adresse.") }), formToObject(fd));
  if (!p.ok) return p;
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(p.data.email, {
    redirectTo: `${await origin()}/auth/callback?next=/passwort-neu`,
  });
  return { ok: true, message: "Falls ein Konto existiert, haben wir dir einen Link zum Zurücksetzen gesendet." };
}

export async function updatePassword(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(
    z.object({ password: zPassword, confirm: z.string() }).refine((d) => d.password === d.confirm, {
      message: "Die Passwörter stimmen nicht überein.", path: ["confirm"],
    }),
    formToObject(fd),
  );
  if (!p.ok) return p;
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: p.data.password });
  if (error) {
    if (error.code === "reauthentication_needed") return { ok: false, error: "Bitte melde dich erneut an und versuche es dann noch einmal." };
    if (error.code === "same_password") return { ok: false, error: "Das neue Passwort muss sich vom alten unterscheiden." };
    return { ok: false, error: "Passwort konnte nicht geändert werden." };
  }
  return { ok: true, message: "Dein Passwort wurde geändert." };
}

export async function verifyMfa(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ code: z.string().regex(/^\d{6}$/, "6-stelliger Code"), next: z.string().optional() }), formToObject(fd));
  if (!p.ok) return p;
  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const totp = factors?.totp.find((f) => f.status === "verified");
  if (!totp) return { ok: false, error: "Kein Authenticator eingerichtet." };
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: p.data.code });
  if (error) return { ok: false, error: "Der Code ist ungültig oder abgelaufen." };
  redirect(safeNext(p.data.next));
}

export async function signOut(scope: "local" | "global" = "local") {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope });
  redirect("/anmelden");
}

export async function signInWithProvider(provider: "google" | "apple") {
  const enabled = provider === "google" ? process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true" : process.env.NEXT_PUBLIC_AUTH_APPLE === "true";
  if (!enabled) return;
  const supabase = await createClient();
  const { data } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo: `${await origin()}/auth/callback?next=/uebersicht` },
  });
  if (data.url) redirect(data.url);
}
