"use client";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Field, Input } from "@/components/ui/input";
import { forgotPassword } from "../actions";

export default function ForgotPage() {
  return (
    <Card>
      <CardContent className="p-6">
        <h1 className="text-xl font-semibold tracking-tight">Passwort vergessen</h1>
        <p className="mt-1 text-[14px] text-muted">Wir senden dir einen Link zum Zurücksetzen.</p>
        <ActionForm action={forgotPassword} className="mt-6 space-y-4">
          {(s) => (
            <>
              <Field label="E-Mail" htmlFor="email" error={fieldError(s, "email")}>
                <Input id="email" name="email" type="email" autoComplete="email" required />
              </Field>
              <SubmitButton className="w-full" size="lg">Link senden</SubmitButton>
            </>
          )}
        </ActionForm>
        <p className="mt-6 text-center text-[14px]"><Link href="/anmelden" className="text-primary hover:underline">Zurück zur Anmeldung</Link></p>
      </CardContent>
    </Card>
  );
}
