"use client";
import { useActionState } from "react";
import { SubmitButton } from "@/components/forms/form-kit";
import { acceptInviteToken } from "./actions";

export function AcceptForm({ token }: { token: string }) {
  const [state, action] = useActionState(acceptInviteToken, null);
  return (
    <form action={action} className="mt-6">
      <input type="hidden" name="token" value={token} />
      {state && !state.ok && <p role="alert" className="mb-3 text-sm text-danger">{state.error}</p>}
      <SubmitButton className="w-full">Haushalt beitreten</SubmitButton>
    </form>
  );
}
