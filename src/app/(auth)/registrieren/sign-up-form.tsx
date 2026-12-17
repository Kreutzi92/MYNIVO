"use client";
import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Field, Input } from "@/components/ui/input";
import { signUp } from "../actions";

export function SignUpForm({ next, email }: { next?: string; email?: string }) {
  const [done, setDone] = useState<string | null>(null);
  if (done) {
    return (
      <div className="mt-6 rounded-2xl bg-success-soft p-4 text-[14px] text-fg" role="status">
        <MailCheck className="mb-2 size-5 text-success" aria-hidden />
        {done}
      </div>
    );
  }
  return (
    <ActionForm action={signUp} className="mt-6 space-y-4" successToast={false} onSuccess={(s) => s.ok && setDone(s.message ?? "")}>
      {(s) => (
        <>
          {next && <input type="hidden" name="next" value={next} />}
          <Field label="Vorname" htmlFor="first_name" error={fieldError(s, "first_name")}>
            <Input id="first_name" name="first_name" autoComplete="given-name" required />
          </Field>
          <Field label="E-Mail" htmlFor="email" error={fieldError(s, "email")}>
            <Input id="email" name="email" type="email" autoComplete="email" defaultValue={email} required />
          </Field>
          <Field label="Passwort" htmlFor="password" error={fieldError(s, "password")} hint="Mindestens 10 Zeichen, Buchstaben und Ziffern.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={10} />
          </Field>
          <label className="flex items-start gap-3 text-[13px] text-muted">
            <input type="checkbox" name="consent" className="mt-0.5 size-4 accent-[var(--primary)]" required />
            <span>Ich habe die <Link href="/datenschutz" className="text-primary hover:underline">Datenschutzhinweise</Link> gelesen und stimme der Verarbeitung meiner Daten zu.</span>
          </label>
          {fieldError(s, "consent") && <p role="alert" className="text-[13px] text-danger">{fieldError(s, "consent")}</p>}
          <SubmitButton className="w-full" size="lg">Konto erstellen</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
