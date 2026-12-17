"use client";
import { useTransition } from "react";
import Link from "next/link";
import { Download, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { notify } from "@/components/forms/row-actions";
import { formatDateTime } from "@/lib/tz";
import { SettingsCard } from "../client";
import { deleteAccount, setAiConsent } from "../actions";

export function PrivacySettings({ aiConsent, aiConsentAt, ownedHouseholds }: { aiConsent: boolean; aiConsentAt: string | null; ownedHouseholds: string[] }) {
  const [pending, start] = useTransition();
  return (
    <>
      <SettingsCard title="MYNIVO AI" description="Der Assistent arbeitet nur mit deiner Einwilligung und nur mit Daten, die du ohnehin sehen darfst.">
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 size-5 text-primary" />
          <div className="flex-1 text-sm">
            <p className="font-medium">Einwilligung zur Verarbeitung durch MYNIVO AI</p>
            <p className="text-muted">Gesundheitsdaten werden nie automatisch einbezogen. Aktionen führt die AI nur nach deiner ausdrücklichen Bestätigung aus.
              {aiConsent && aiConsentAt && <> Erteilt am {formatDateTime(aiConsentAt)}.</>}</p>
          </div>
          <Switch checked={aiConsent} disabled={pending} aria-label="Einwilligung MYNIVO AI"
            onCheckedChange={(v) => start(async () => { notify(await setAiConsent(v)); })} />
        </div>
      </SettingsCard>

      <SettingsCard title="Datenexport" description="Alle Daten, die dir gehören, als maschinenlesbare JSON-Datei (Art. 15 & 20 DSGVO).">
        <Button asChild variant="secondary"><a href="/einstellungen/export" download><Download /> Daten exportieren</a></Button>
        <p className="mt-2 text-sm text-muted">Finanzen einzeln als CSV: <Link href="/finanzen/buchungen" className="text-primary hover:underline">Finanzen → Buchungen</Link>. Kalender als ICS im Kalender.</p>
      </SettingsCard>

      <SettingsCard title="Konto löschen" className="border-danger/30" description="Dein Konto und alle privaten Daten werden endgültig gelöscht. Das kann nicht rückgängig gemacht werden.">
        {ownedHouseholds.length > 0 && (
          <p className="mb-3 rounded-xl bg-warning-soft p-3 text-sm">
            Du bist Eigentümer:in von {ownedHouseholds.map((n) => `„${n}“`).join(", ")}. Hat ein Haushalt weitere Mitglieder, übertrage zuerst die Eigentümerschaft unter <Link href="/einstellungen/haushalt" className="text-primary hover:underline">Haushalt</Link>. Haushalte, in denen nur du Mitglied bist, werden mitgelöscht. Deine gemeinsam geteilten Inhalte gehen an die Eigentümer:innen der Haushalte über.
          </p>
        )}
        <ActionForm action={deleteAccount} className="grid gap-3 sm:max-w-sm" resetOnSuccess={false}>
          {(s) => (
            <>
              <Field label="Zur Bestätigung LÖSCHEN eingeben" htmlFor="del-confirm" error={fieldError(s, "confirm")}>
                <Input id="del-confirm" name="confirm" autoComplete="off" required />
              </Field>
              <Field label="Passwort" htmlFor="del-pw" error={fieldError(s, "password")}>
                <Input id="del-pw" name="password" type="password" autoComplete="current-password" required />
              </Field>
              <SubmitButton variant="danger" className="justify-self-start"><Trash2 /> Konto endgültig löschen</SubmitButton>
            </>
          )}
        </ActionForm>
      </SettingsCard>
    </>
  );
}
