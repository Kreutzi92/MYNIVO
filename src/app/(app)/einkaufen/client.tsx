"use client";
import { useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { centsToInput } from "@/lib/money";
import { saveList } from "./actions";

export type ListRow = { id: string; name: string; store: string | null; budget_cents: number | null };

export function ListFields({ l, scope, s }: { l?: ListRow; scope: "me" | "family"; s: Parameters<typeof fieldError>[0] }) {
  return (
    <>
      {l && <input type="hidden" name="id" value={l.id} />}
      <Field label="Name" htmlFor="ln" error={fieldError(s, "name")}><Input id="ln" name="name" defaultValue={l?.name ?? ""} placeholder="z. B. Wocheneinkauf" required autoFocus /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Geschäft" htmlFor="ls" hint="optional"><Input id="ls" name="store" defaultValue={l?.store ?? ""} placeholder="z. B. Wochenmarkt" /></Field>
        <Field label="Budget" htmlFor="lb" hint="optional"><Input id="lb" name="budget" inputMode="decimal" className="num" defaultValue={centsToInput(l?.budget_cents)} placeholder="0,00" /></Field>
      </div>
      {!l && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function ListDialog({ scope }: { scope: "me" | "family" }) {
  const [manual, setManual] = useState(false);
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const fromUrl = sp.get("neu") === "liste" || sp.get("neu") === "artikel";
  const open = manual || fromUrl;
  const setOpen = (o: boolean) => {
    setManual(o);
    if (!o && fromUrl) router.replace(path, { scroll: false });
  };
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><Plus /> Liste</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Neue Einkaufsliste">
          <ActionForm action={saveList} className="space-y-4" onSuccess={(r) => {
            setManual(false);
            const id = (r.ok && (r.data as { id?: string } | undefined)?.id) || null;
            if (id) router.push(`/einkaufen/${id}`);
          }}>
            {(s) => <ListFields scope={scope} s={s} />}
          </ActionForm>
        </DialogContent>
      </Dialog>
    </>
  );
}
