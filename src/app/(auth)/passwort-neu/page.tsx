"use client";
import { useRouter } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Field, Input } from "@/components/ui/input";
import { updatePassword } from "../actions";

export default function NewPasswordPage() {
  const router = useRouter();
  return (
    <Card>
      <CardContent className="p-6">
        <h1 className="text-xl font-semibold tracking-tight">Neues Passwort</h1>
        <ActionForm action={updatePassword} className="mt-6 space-y-4" onSuccess={() => router.push("/uebersicht")}>
          {(s) => (
            <>
              <Field label="Neues Passwort" htmlFor="password" error={fieldError(s, "password")}>
                <Input id="password" name="password" type="password" autoComplete="new-password" required />
              </Field>
              <Field label="Wiederholen" htmlFor="confirm" error={fieldError(s, "confirm")}>
                <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
              </Field>
              <SubmitButton className="w-full" size="lg">Passwort speichern</SubmitButton>
            </>
          )}
        </ActionForm>
      </CardContent>
    </Card>
  );
}
