"use client";
import { createContext, startTransition, useActionState, useCallback, useContext, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { toast } from "sonner";
import { invalidateAppData } from "@/lib/data/query-client";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import type { ActionResult } from "@/lib/server/actions";

const PendingContext = createContext(false);

export function SubmitButton({ children, ...props }: ButtonProps) {
  const status = useFormStatus();
  const ctxPending = useContext(PendingContext);
  const pending = status.pending || ctxPending;
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}

type Action = (prev: ActionResult<unknown> | null, fd: FormData) => Promise<ActionResult<unknown>>;

/**
 * Formular mit Server Action, Feldfehlern und Toasts.
 * onSuccess wird nach erfolgreicher Aktion aufgerufen (z. B. Dialog schließen).
 */
export function ActionForm({ action, children, className, onSuccess, resetOnSuccess = true, successToast = true }: {
  action: Action; children: React.ReactNode | ((state: ActionResult<unknown> | null) => React.ReactNode);
  className?: string; onSuccess?: (s: ActionResult<unknown>) => void; resetOnSuccess?: boolean; successToast?: boolean;
}) {
  // Toasts direkt nach der Antwort – nicht erst im Effekt. Sonst gehen sie verloren,
  // wenn die Revalidierung das Formular entfernt (z. B. Karte wechselt die Liste).
  const withToast = useCallback(async (prev: ActionResult<unknown> | null, fd: FormData) => {
    const r = await action(prev, fd);
    if (r.ok) { invalidateAppData(); if (successToast && r.message) toast.success(r.message); }
    // Feldfehler stehen am Feld; zusätzlich eine kurze Meldung, falls ein Fehler kein sichtbares Feld hat
    else toast.error(r.fieldErrors && Object.keys(r.fieldErrors).length ? `Bitte Eingaben prüfen: ${r.error}` : r.error);
    return r;
  }, [action, successToast]);
  const [state, formAction, isPending] = useActionState(withToast, null);
  const ref = useRef<HTMLFormElement>(null);
  const handled = useRef<ActionResult<unknown> | null>(null);
  useEffect(() => {
    if (!state || handled.current === state) return;
    handled.current = state;
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    }
  }, [state, onSuccess, resetOnSuccess]);
  return (
    // Eigenes onSubmit statt <form action>: React würde das Formular sonst auch bei
    // Validierungsfehlern zurücksetzen und Eingaben gingen verloren.
    <PendingContext.Provider value={isPending}>
      <form ref={ref} className={className} noValidate onSubmit={(e) => {
        e.preventDefault();
        if (isPending) return;
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }}>
        {typeof children === "function" ? children(state) : children}
      </form>
    </PendingContext.Provider>
  );
}

export function fieldError(state: ActionResult<unknown> | null, name: string) {
  return state && !state.ok ? state.fieldErrors?.[name]?.[0] : undefined;
}
