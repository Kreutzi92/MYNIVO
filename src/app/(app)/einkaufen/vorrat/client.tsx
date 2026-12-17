"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Minus, Plus, Pencil, Trash2, ShoppingCart, AlertTriangle, CalendarClock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { diffDays, formatDate } from "@/lib/dates";
import { adjustInventory, deleteInventory, inventoryToList, saveInventory } from "../actions";

type Inv = { id: string; name: string; quantity: number; unit: string | null; min_quantity: number | null; best_before: string | null; location: string | null };
type S = Parameters<typeof fieldError>[0];
const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function Fields({ i, scope, s }: { i?: Inv; scope: "me" | "family"; s: S }) {
  return (
    <>
      {i && <input type="hidden" name="id" value={i.id} />}
      <Field label="Artikel" htmlFor="vn" error={fieldError(s, "name")}><Input id="vn" name="name" defaultValue={i?.name} placeholder="z. B. Nudeln" required /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Bestand" htmlFor="vq" error={fieldError(s, "quantity")}><Input id="vq" name="quantity" inputMode="decimal" className="num" defaultValue={num(i?.quantity ?? 1)} /></Field>
        <Field label="Einheit" htmlFor="vu"><Input id="vu" name="unit" defaultValue={i?.unit ?? ""} placeholder="Pck." /></Field>
        <Field label="Mindestens" htmlFor="vm" error={fieldError(s, "min_quantity")}><Input id="vm" name="min_quantity" inputMode="decimal" className="num" defaultValue={num(i?.min_quantity)} placeholder="–" /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Mindestens haltbar bis" htmlFor="vb"><Input id="vb" type="date" name="best_before" defaultValue={i?.best_before ?? ""} /></Field>
        <Field label="Ort" htmlFor="vl"><Input id="vl" name="location" defaultValue={i?.location ?? ""} placeholder="Keller, Kühlschrank …" /></Field>
      </div>
      {!i && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function InventoryDialog({ scope }: { scope: "me" | "family" }) {
  return (
    <FormDialog title="Vorrat erfassen" action={saveInventory} openParam="vorrat" trigger={<Button size="sm"><Plus /> Vorrat</Button>}>
      {(s) => <Fields scope={scope} s={s} />}
    </FormDialog>
  );
}

export function InventoryList({ items, lists, today, scope }: { items: Inv[]; lists: { id: string; name: string }[]; today: string; scope: "me" | "family" }) {
  const [edit, setEdit] = useState<Inv | null>(null);
  const [target, setTarget] = useState(lists[0]?.id ?? "");
  const [pending, start] = useTransition();
  const low = items.filter((i) => i.min_quantity != null && i.quantity <= i.min_quantity);
  const run = (p: Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => { const r = await p; if (r.ok) { if (r.message) toast.success(r.message); } else toast.error(r.error); });

  return (
    <div className="space-y-4">
      {low.length > 0 && (
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <AlertTriangle className="size-5 text-warning" />
          <p className="flex-1 text-[14px]"><strong>{low.length}</strong> {low.length === 1 ? "Artikel ist" : "Artikel sind"} knapp.</p>
          {lists.length > 0 ? (
            <div className="flex items-center gap-2">
              <label htmlFor="inv-list" className="sr-only">Liste</label>
              <Select id="inv-list" value={target} onChange={(e) => setTarget(e.target.value)} className="h-9 w-auto">{lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>
              <Button size="sm" disabled={pending} onClick={() => run(inventoryToList(target, low.map((l) => l.id)))}><ShoppingCart /> Auf die Liste</Button>
            </div>
          ) : <p className="text-[12px] text-muted">Lege eine Einkaufsliste an, um knappe Artikel direkt zu übernehmen.</p>}
        </Card>
      )}
      <Card className="divide-y divide-line">
        {items.map((i) => {
          const isLow = i.min_quantity != null && i.quantity <= i.min_quantity;
          const days = i.best_before ? diffDays(today, i.best_before) : null;
          return (
            <div key={i.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">{i.name}
                  {isLow && <Badge tone="warning">knapp</Badge>}
                  {days != null && days < 0 && <Badge tone="danger"><CalendarClock className="size-3" /> abgelaufen</Badge>}
                  {days != null && days >= 0 && days <= 7 && <Badge tone="warning"><CalendarClock className="size-3" /> {days === 0 ? "heute" : `in ${days} T.`}</Badge>}
                </p>
                <p className="text-[12px] text-muted">
                  {i.location ?? ""}{i.location && (i.min_quantity != null || i.best_before) ? " · " : ""}
                  {i.min_quantity != null && `min. ${num(i.min_quantity)}${i.unit ? " " + i.unit : ""}`}
                  {i.min_quantity != null && i.best_before ? " · " : ""}{i.best_before && `MHD ${formatDate(i.best_before)}`}
                </p>
              </div>
              <div className="flex items-center gap-1" role="group" aria-label={`Bestand ${i.name}`}>
                <Button size="iconSm" variant="ghost" aria-label="Weniger" disabled={pending || i.quantity <= 0} onClick={() => run(adjustInventory(i.id, -1))}><Minus /></Button>
                <span className="min-w-12 text-center text-[14px] num">{num(i.quantity)}{i.unit ? ` ${i.unit}` : ""}</span>
                <Button size="iconSm" variant="ghost" aria-label="Mehr" disabled={pending} onClick={() => run(adjustInventory(i.id, 1))}><Plus /></Button>
              </div>
              <Button size="iconSm" variant="ghost" aria-label={`${i.name} bearbeiten`} onClick={() => setEdit(i)}><Pencil /></Button>
              <Button size="iconSm" variant="ghost" aria-label={`${i.name} löschen`} onClick={() => confirm(`${i.name} aus dem Vorrat löschen?`) && run(deleteInventory(i.id))}><Trash2 /></Button>
            </div>
          );
        })}
      </Card>
      {edit && <ControlledFormDialog title="Vorrat bearbeiten" action={saveInventory} onClose={() => setEdit(null)}>{(s) => <Fields i={edit} scope={scope} s={s} />}</ControlledFormDialog>}
    </div>
  );
}
