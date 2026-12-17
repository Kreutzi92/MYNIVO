"use client";
import { MoreHorizontal, Trash2, CheckCircle2, Clock, Upload } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormDialog } from "@/components/forms/dialogs";
import { SubmitButton } from "@/components/forms/form-kit";
import { deleteTransaction, importCsv, setTransactionStatus } from "../actions";

export function TxRowActions({ id, status }: { id: string; status: string }) {
  const [, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>) =>
    start(async () => { const r = await fn(); if (r.ok) toast.success(r.message ?? "Erledigt"); else toast.error(r.error); });
  return (
    <Dropdown>
      <DropdownTrigger className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-field" aria-label="Aktionen"><MoreHorizontal className="size-4" /></DropdownTrigger>
      <DropdownContent>
        {status === "pending"
          ? <DropdownItem onSelect={() => run(() => setTransactionStatus(id, "posted"))}><CheckCircle2 /> Als gebucht markieren</DropdownItem>
          : <DropdownItem onSelect={() => run(() => setTransactionStatus(id, "pending"))}><Clock /> Als vorgemerkt markieren</DropdownItem>}
        <DropdownItem className="text-danger" onSelect={() => { if (confirm("Buchung wirklich löschen?")) run(() => deleteTransaction(id)); }}><Trash2 /> Löschen</DropdownItem>
      </DropdownContent>
    </Dropdown>
  );
}

export function CsvImport({ accounts }: { accounts: { id: string; name: string }[] }) {
  return (
    <FormDialog title="CSV importieren" description="Spalten „Datum“ und „Betrag“ werden automatisch erkannt. Doppelte Zeilen werden übersprungen." action={importCsv}
      trigger={<Button variant="outline" size="sm"><Upload /> CSV-Import</Button>}>
      {() => (
        <>
          <Field label="Konto" htmlFor="imp-acc"><Select id="imp-acc" name="account_id">{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Datei" htmlFor="imp-file" hint="Max. 2 MB, Trennzeichen ; oder ,"><Input id="imp-file" name="file" type="file" accept=".csv,text/csv" className="pt-2.5" required /></Field>
          <SubmitButton className="w-full">Importieren</SubmitButton>
        </>
      )}
    </FormDialog>
  );
}
