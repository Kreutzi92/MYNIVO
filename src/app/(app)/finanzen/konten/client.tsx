"use client";
import { MoreHorizontal, Plus, Pencil, Archive, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { SignedMoneyInput } from "@/components/forms/signed-money-input";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import { archiveAccount, deleteAccount, saveAccount } from "../actions";
import type { Database } from "@/lib/supabase/database.types";
import { centsToInput } from "@/lib/money";

type Account = Database["public"]["Tables"]["accounts"]["Row"];
const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#3B82F6", "#EC4899", "#14B8A6", "#70757D"];

function AccountFields({ a, scope, today, s }: { a?: Account; scope: "me" | "family"; today: string; s: Parameters<typeof fieldError>[0] }) {
  return (
    <>
      {a && <input type="hidden" name="id" value={a.id} />}
      <Field label="Name" htmlFor="acc-name" error={fieldError(s, "name")}><Input id="acc-name" name="name" defaultValue={a?.name} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Art" htmlFor="acc-type">
          <Select id="acc-type" name="type" defaultValue={a?.type ?? "checking"}>
            <option value="checking">Girokonto</option><option value="savings">Sparkonto</option><option value="call_money">Tagesgeld</option>
            <option value="cash">Bargeld</option><option value="credit_card">Kreditkarte</option><option value="paypal">PayPal</option><option value="custom">Sonstiges</option>
          </Select>
        </Field>
        <Field label="Farbe" htmlFor="acc-color">
          <Select id="acc-color" name="color" defaultValue={a?.color ?? COLORS[0]}>{COLORS.map((c, i) => <option key={c} value={c}>{["Indigo", "Grün", "Orange", "Rot", "Blau", "Pink", "Türkis", "Grau"][i]}</option>)}</Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Anfangssaldo" htmlFor="acc-bal" error={fieldError(s, "opening_balance")} hint="Stand am Stichtag · ± für Minus/Dispo">
          <SignedMoneyInput id="acc-bal" name="opening_balance" defaultCents={a ? a.opening_balance_cents : 0} required />
        </Field>
        <Field label="Stichtag" htmlFor="acc-date"><Input id="acc-date" type="date" name="opening_date" defaultValue={a?.opening_date ?? today} required /></Field>
      </div>
      <Field label="Dispo / Kreditrahmen" htmlFor="acc-limit" error={fieldError(s, "credit_limit")}
        hint="Wie weit das Konto ins Minus darf – z. B. 2.000. Leer lassen, wenn es keinen gibt. Nur bei Giro, Kreditkarte, Sonstiges.">
        <Input id="acc-limit" name="credit_limit" inputMode="decimal" className="num" placeholder="0,00"
          defaultValue={a?.credit_limit_cents ? centsToInput(a.credit_limit_cents) : ""} />
      </Field>
      <label className="flex items-center gap-3 text-[14px]">
        <input type="checkbox" name="is_liquid" defaultChecked={a?.is_liquid ?? true} className="size-4 accent-[var(--primary)]" />
        Zählt zum frei verfügbaren Geld
      </label>
      {!a && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function AccountDialog({ scope, today }: { scope: "me" | "family"; today: string }) {
  return (
    <FormDialog title="Neues Konto" action={saveAccount} openParam="konto" trigger={<Button size="sm"><Plus /> Konto</Button>}>
      {(s) => <AccountFields scope={scope} today={today} s={s} />}
    </FormDialog>
  );
}

export function AccountActions({ account, today, scope }: { account: Account; today: string; scope: "me" | "family" }) {
  const [edit, setEdit] = useState(false);
  const [, start] = useTransition();
  return (
    <>
      <Dropdown>
        <DropdownTrigger className="grid size-8 place-items-center rounded-lg text-muted hover:bg-field" aria-label="Kontoaktionen"><MoreHorizontal className="size-4" /></DropdownTrigger>
        <DropdownContent>
          <DropdownItem onSelect={() => setEdit(true)}><Pencil /> Bearbeiten</DropdownItem>
          <DropdownItem onSelect={() => start(async () => { const r = await archiveAccount(account.id, !account.archived); if (r.ok) toast.success(r.message!); else toast.error(r.error); })}><Archive /> {account.archived ? "Wiederherstellen" : "Archivieren"}</DropdownItem>
          <DropdownItem className="text-danger" onSelect={() => { if (confirm("Konto inklusive aller Buchungen löschen? Das kann nicht rückgängig gemacht werden.")) start(async () => { const r = await deleteAccount(account.id); if (r.ok) toast.success(r.message!); else toast.error(r.error); }); }}><Trash2 /> Löschen</DropdownItem>
        </DropdownContent>
      </Dropdown>
      {edit && (
        <EditAccount account={account} today={today} scope={scope} onClose={() => setEdit(false)} />
      )}
    </>
  );
}

function EditAccount({ account, today, scope, onClose }: { account: Account; today: string; scope: "me" | "family"; onClose: () => void }) {
  return (
    <ControlledFormDialog title="Konto bearbeiten" action={saveAccount} onClose={onClose}>
      {(s) => <AccountFields a={account} scope={scope} today={today} s={s} />}
    </ControlledFormDialog>
  );
}

