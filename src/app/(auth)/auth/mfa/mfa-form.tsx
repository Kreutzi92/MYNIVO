"use client";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Field, Input } from "@/components/ui/input";
import { verifyMfa } from "../../actions";

export function MfaForm({ next }: { next: string }) {
  return (
    <ActionForm action={verifyMfa} className="mt-6 space-y-4" resetOnSuccess={false}>
      {(s) => (
        <>
          <input type="hidden" name="next" value={next} />
          <Field label="Code" htmlFor="code" error={fieldError(s, "code")}>
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} className="text-center text-xl tracking-[0.5em] num" required />
          </Field>
          <SubmitButton className="w-full" size="lg">Bestätigen</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
