"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { KeyRound, Laptop, LogOut, ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { ActionButton } from "@/components/forms/dialogs";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/tz";
import { SettingsCard } from "../client";
import { changePassword, revokeSession, signOutOthers } from "../actions";

type Session = { id: string; user_agent: string; ip: string; created_at: string; updated_at: string; aal: string; current: boolean };
type Factor = { id: string; name: string; status: string; created_at: string };

function deviceLabel(ua: string) {
  if (!ua) return "Unbekanntes Gerät";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return [br, os].filter(Boolean).join(" auf ");
}

export function SecuritySettings({ email, hasPassword, totp, sessions }: { email: string; hasPassword: boolean; totp: Factor[]; sessions: Session[] }) {
  const verified = totp.filter((f) => f.status === "verified");
  return (
    <>
      <SettingsCard title="Passwort" description={hasPassword ? "Mindestens 10 Zeichen. Zur Sicherheit fragen wir dein aktuelles Passwort ab." : "Du meldest dich über einen externen Anbieter an."}>
        {hasPassword ? (
          <ActionForm action={changePassword} className="grid gap-3 sm:max-w-sm">
            {(s) => (
              <>
                <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
                <Field label="Aktuelles Passwort" htmlFor="pw-cur" error={fieldError(s, "current")}><Input id="pw-cur" name="current" type="password" autoComplete="current-password" required /></Field>
                <Field label="Neues Passwort" htmlFor="pw-new" error={fieldError(s, "password")}><Input id="pw-new" name="password" type="password" autoComplete="new-password" minLength={10} required /></Field>
                <Field label="Neues Passwort wiederholen" htmlFor="pw-rep" error={fieldError(s, "confirm")}><Input id="pw-rep" name="confirm" type="password" autoComplete="new-password" required /></Field>
                <SubmitButton className="justify-self-start"><KeyRound /> Passwort ändern</SubmitButton>
              </>
            )}
          </ActionForm>
        ) : <p className="text-sm text-muted">Passwort-Änderung ist hier nicht nötig.</p>}
      </SettingsCard>

      <TwoFactor verified={verified} />

      <SettingsCard title="Angemeldete Geräte" description="Aktive Sitzungen deines Kontos.">
        <ul className="divide-y divide-line">
          {sessions.map((s) => (
            <li key={s.id} className="flex items-center gap-3 py-3">
              <span className="grid size-9 place-items-center rounded-xl bg-field">{/Mobile|iPhone|Android/.test(s.user_agent) ? <Smartphone className="size-4" /> : <Laptop className="size-4" />}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{deviceLabel(s.user_agent)} {s.current && <Badge tone="success">Dieses Gerät</Badge>}</p>
                <p className="text-sm text-muted">Zuletzt aktiv {formatDateTime(s.updated_at)}{s.ip ? ` · ${s.ip}` : ""}{s.aal === "aal2" ? " · 2FA" : ""}</p>
              </div>
              {!s.current && <ActionButton size="sm" variant="ghost" run={() => revokeSession(s.id)} aria-label="Sitzung abmelden"><LogOut /></ActionButton>}
            </li>
          ))}
        </ul>
        {sessions.length > 1 && (
          <ActionButton variant="secondary" className="mt-3" confirm="Alle anderen Geräte abmelden?" run={signOutOthers}><LogOut /> Alle anderen abmelden</ActionButton>
        )}
      </SettingsCard>
    </>
  );
}

function TwoFactor({ verified }: { verified: Factor[] }) {
  const router = useRouter();
  const [enroll, setEnroll] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const sb = createClient();

  const begin = () => start(async () => {
    // Nicht abgeschlossene alte Faktoren aufräumen (sonst Namenskonflikt)
    const { data: list } = await sb.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: `Authenticator ${new Date().toLocaleDateString("de-DE")}` });
    if (error || !data) { toast.error("2FA konnte nicht gestartet werden."); return; }
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode(""); setError(null);
  });

  const verify = () => start(async () => {
    if (!enroll) return;
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: enroll.id, code: code.replace(/\s/g, "") });
    if (error) { setError("Code ist falsch oder abgelaufen."); return; }
    toast.success("Zwei-Faktor-Anmeldung aktiviert.");
    setEnroll(null);
    router.refresh();
  });

  const disable = (id: string) => start(async () => {
    if (!window.confirm("Zwei-Faktor-Anmeldung wirklich deaktivieren?")) return;
    const { error } = await sb.auth.mfa.unenroll({ factorId: id });
    if (error) { toast.error(error.message.includes("aal2") ? "Bitte melde dich zuerst mit deinem 2FA-Code an." : "Deaktivieren fehlgeschlagen."); return; }
    toast.success("2FA deaktiviert.");
    router.refresh();
  });

  const cancel = async () => {
    if (enroll) await sb.auth.mfa.unenroll({ factorId: enroll.id });
    setEnroll(null);
  };

  return (
    <SettingsCard title="Zwei-Faktor-Anmeldung" description="Zusätzlicher Code aus einer Authenticator-App (z. B. Aegis, 2FAS, 1Password).">
      {verified.length ? (
        <ul className="space-y-2">
          {verified.map((f) => (
            <li key={f.id} className="flex items-center gap-3">
              <ShieldCheck className="size-5 text-success" />
              <span className="flex-1"><span className="font-medium">{f.name}</span> <span className="text-sm text-muted">seit {formatDateTime(f.created_at)}</span></span>
              <Button size="sm" variant="ghost" onClick={() => disable(f.id)} disabled={pending}><ShieldOff /> Deaktivieren</Button>
            </li>
          ))}
        </ul>
      ) : (
        <Button onClick={begin} disabled={pending}><ShieldCheck /> 2FA einrichten</Button>
      )}

      <Dialog open={!!enroll} onOpenChange={(o) => { if (!o) void cancel(); }}>
        <DialogContent title="2FA einrichten" description="Scanne den QR-Code mit deiner Authenticator-App und gib den 6-stelligen Code ein.">
          {enroll && (
            <div className="space-y-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- data: SVG von Supabase */}
              <img src={enroll.qr} alt="QR-Code für die Authenticator-App" className="mx-auto size-48 rounded-xl bg-white p-2" />
              <p className="text-center text-xs text-muted">Manuell: <code className="num select-all break-all">{enroll.secret}</code></p>
              <Field label="Code" htmlFor="totp" error={error ?? undefined}>
                <Input id="totp" inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} className="text-center text-lg tracking-[0.4em] num" />
              </Field>
              <Button className="w-full" onClick={verify} disabled={pending || code.replace(/\s/g, "").length !== 6}>Aktivieren</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </SettingsCard>
  );
}
