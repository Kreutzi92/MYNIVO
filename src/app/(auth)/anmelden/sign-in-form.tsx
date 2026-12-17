"use client";
import Link from "next/link";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Field, Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { signIn, signInWithProvider } from "../actions";

export function SignInForm({ next, google, apple }: { next?: string; google: boolean; apple: boolean }) {
  return (
    <>
      <ActionForm action={signIn} className="mt-6 space-y-4" resetOnSuccess={false}>
        {(s) => (
          <>
            <input type="hidden" name="next" value={next ?? ""} />
            <Field label="E-Mail" htmlFor="email" error={fieldError(s, "email")}>
              <Input id="email" name="email" type="email" autoComplete="email" inputMode="email" required />
            </Field>
            <Field label="Passwort" htmlFor="password" error={fieldError(s, "password")}>
              <Input id="password" name="password" type="password" autoComplete="current-password" required />
            </Field>
            <div className="flex justify-end">
              <Link href="/passwort-vergessen" className="text-[13px] text-primary hover:underline">Passwort vergessen?</Link>
            </div>
            <SubmitButton className="w-full" size="lg">Anmelden</SubmitButton>
          </>
        )}
      </ActionForm>
      {(google || apple) && (
        <div className="mt-4 grid gap-2">
          {google && <form action={signInWithProvider.bind(null, "google")}><Button variant="outline" className="w-full">Mit Google fortfahren</Button></form>}
          {apple && <form action={signInWithProvider.bind(null, "apple")}><Button variant="outline" className="w-full">Mit Apple fortfahren</Button></form>}
        </div>
      )}
    </>
  );
}
