"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { Field, Input, Select } from "@/components/ui/input";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { centsToInput } from "@/lib/money";
import { saveMySplit, setFinanceModel } from "../actions";

export function ModelSelect({ value, canEdit, labels }: { value: string; canEdit: boolean; labels: Record<string, string> }) {
  const [pending, start] = useTransition();
  return (
    <Field label="Wie teilt ihr gemeinsame Kosten?" htmlFor="fin-model" hint={canEdit ? undefined : "Nur Eigentümer und Administratoren können das Modell ändern."}>
      <Select id="fin-model" value={value} disabled={!canEdit || pending} onChange={(e) => start(async () => {
        const r = await setFinanceModel(e.target.value);
        if (r.ok) toast.success(r.message ?? "Gespeichert."); else toast.error(r.error);
      })}>
        {Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </Select>
    </Field>
  );
}

export function MySplitForm({ percent, fixedCents }: { percent: number | null; fixedCents: number | null }) {
  return (
    <ActionForm action={saveMySplit} className="space-y-4">
      {(s) => (
        <>
          <Field label="Prozentanteil" htmlFor="sp" error={fieldError(s, "split_percent")} hint="Bei einkommensabhängiger Aufteilung trägst du nur dein Ergebnis ein – nicht dein Einkommen.">
            <Input id="sp" name="split_percent" inputMode="decimal" className="num" defaultValue={percent == null ? "" : String(percent).replace(".", ",")} placeholder="z. B. 60" />
          </Field>
          <Field label="Fester Monatsbeitrag" htmlFor="fc" error={fieldError(s, "fixed_contribution")}>
            <Input id="fc" name="fixed_contribution" inputMode="decimal" className="num" defaultValue={centsToInput(fixedCents)} placeholder="0,00" />
          </Field>
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
