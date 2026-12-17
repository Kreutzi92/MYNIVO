"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { invalidateAppData } from "@/lib/data/query-client";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { parseMoney, formatCents } from "@/lib/money";
import { saveTransaction } from "@/app/(app)/finanzen/actions";

export type AccountOpt = { id: string; name: string };
export type CategoryOpt = { id: string; name: string; kind: string; parent_id: string | null };
export type TxEdit = {
  id: string; kind: "income" | "expense" | "transfer" | "refund"; amount_cents: number; account_id: string;
  booked_on: string; description: string; counterparty: string | null; category_id: string | null; note: string | null; status: "pending" | "posted";
};

const schema = z.object({
  kind: z.enum(["expense", "income", "transfer", "refund"]),
  amount: z.string().refine((v) => (parseMoney(v) ?? 0) > 0, "Bitte gib einen Betrag größer 0 ein."),
  account_id: z.string().uuid("Bitte wähle ein Konto."),
  to_account_id: z.string().optional(),
  booked_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Datum fehlt."),
  status: z.enum(["posted", "pending"]),
  description: z.string().max(200),
  counterparty: z.string().max(120).optional(),
  category_id: z.string().optional(),
  note: z.string().max(2000).optional(),
}).refine((d) => d.kind !== "transfer" || (d.to_account_id && d.to_account_id !== d.account_id), {
  path: ["to_account_id"], message: "Bitte ein anderes Zielkonto wählen.",
});
type Values = z.infer<typeof schema>;

export function TransactionDialog({ accounts, categories, today, open, onOpenChange, initialKind = "expense", edit }: {
  accounts: AccountOpt[]; categories: CategoryOpt[]; today: string;
  open: boolean; onOpenChange: (o: boolean) => void; initialKind?: "expense" | "income" | "transfer"; edit?: TxEdit | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // Ein Schlüssel pro geöffnetem Dialog: Doppelklick/Retry erzeugt keine Doppelbuchung
  const idemKey = useRef<string>("");
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      kind: initialKind, amount: "", account_id: accounts[0]?.id ?? "", booked_on: today, status: "posted",
      description: "", counterparty: "", category_id: "", note: "", to_account_id: accounts[1]?.id ?? "",
    },
  });
  useEffect(() => {
    if (!open) return;
    idemKey.current = crypto.randomUUID();
    form.reset(edit ? {
      kind: edit.kind, amount: formatCents(Math.abs(edit.amount_cents)).replace(/\s?€/, ""), account_id: edit.account_id,
      booked_on: edit.booked_on, status: edit.status, description: edit.description, counterparty: edit.counterparty ?? "",
      category_id: edit.category_id ?? "", note: edit.note ?? "", to_account_id: "",
    } : {
      kind: initialKind, amount: "", account_id: accounts[0]?.id ?? "", booked_on: today, status: "posted",
      description: "", counterparty: "", category_id: "", note: "", to_account_id: accounts.find((a) => a.id !== accounts[0]?.id)?.id ?? "",
    });
  }, [open, edit, initialKind, accounts, today, form]);

  const kind = useWatch({ control: form.control, name: "kind" });
  const cats = useMemo(() => {
    const k = kind === "refund" ? "expense" : kind;
    const roots = categories.filter((c) => c.kind === k && !c.parent_id);
    return roots.flatMap((r) => [r, ...categories.filter((c) => c.parent_id === r.id)]);
  }, [categories, kind]);
  const err = form.formState.errors;

  const submit = (v: Values) => start(async () => {
    const r = await saveTransaction({
      id: edit?.id, kind: v.kind, amount: parseMoney(v.amount)!, account_id: v.account_id,
      to_account_id: v.kind === "transfer" ? v.to_account_id : undefined, booked_on: v.booked_on, status: v.status,
      description: v.description, counterparty: v.counterparty, category_id: v.category_id || null, note: v.note,
      idempotency_key: edit ? undefined : idemKey.current,
    });
    if (!r.ok) return void toast.error(r.error);
    toast.success(r.message ?? "Gespeichert.");
    onOpenChange(false);
    invalidateAppData();
    router.refresh();
  });

  if (!accounts.length) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent title="Noch kein Konto">
          <p className="text-[14px] text-muted">Lege zuerst ein Konto an, um Buchungen zu erfassen.</p>
          <Button className="mt-4 w-full" onClick={() => { onOpenChange(false); router.push("/finanzen/konten?neu=konto"); }}>Konto anlegen</Button>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={edit ? "Buchung bearbeiten" : "Neue Buchung"}>
        <form onSubmit={(e) => form.handleSubmit(submit)(e)} className="space-y-4" noValidate>
          {!edit && (
            <Segmented label="Art" className="w-full" value={kind === "refund" ? "income" : kind}
              onChange={(v) => form.setValue("kind", v as Values["kind"])}
              options={[{ value: "expense", label: "Ausgabe" }, { value: "income", label: "Einnahme" }, { value: "transfer", label: "Umbuchung" }]} />
          )}
          <Field label="Betrag" htmlFor="tx-amount" error={err.amount?.message}>
            <div className="relative">
              <Input id="tx-amount" inputMode="decimal" autoFocus placeholder="0,00" className="h-14 pr-10 text-2xl font-semibold num" aria-invalid={!!err.amount} {...form.register("amount")} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-lg text-muted">€</span>
            </div>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={kind === "transfer" ? "Von Konto" : "Konto"} htmlFor="tx-acc" error={err.account_id?.message}>
              <Select id="tx-acc" {...form.register("account_id")}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
            </Field>
            {kind === "transfer" ? (
              <Field label="Auf Konto" htmlFor="tx-to" error={err.to_account_id?.message}>
                <Select id="tx-to" {...form.register("to_account_id")}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
              </Field>
            ) : (
              <Field label="Datum" htmlFor="tx-date" error={err.booked_on?.message}><Input id="tx-date" type="date" {...form.register("booked_on")} /></Field>
            )}
          </div>
          {kind === "transfer" && <Field label="Datum" htmlFor="tx-date2"><Input id="tx-date2" type="date" {...form.register("booked_on")} /></Field>}
          <Field label="Beschreibung" htmlFor="tx-desc"><Input id="tx-desc" placeholder={kind === "income" ? "z. B. Gehalt" : "z. B. Wocheneinkauf"} {...form.register("description")} /></Field>
          {kind !== "transfer" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Kategorie" htmlFor="tx-cat">
                <Select id="tx-cat" {...form.register("category_id")}>
                  <option value="">Ohne Kategorie</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? "  – " : ""}{c.name}</option>)}
                </Select>
              </Field>
              <Field label={kind === "income" ? "Von" : "Empfänger"} htmlFor="tx-party"><Input id="tx-party" {...form.register("counterparty")} /></Field>
            </div>
          )}
          <details className="group">
            <summary className="cursor-pointer text-[13px] font-medium text-primary">Weitere Angaben</summary>
            <div className="mt-3 space-y-3">
              <Field label="Status" htmlFor="tx-status" hint="Vorgemerkte Buchungen zählen noch nicht zum Kontostand.">
                <Select id="tx-status" {...form.register("status")}><option value="posted">Gebucht</option><option value="pending">Vorgemerkt</option></Select>
              </Field>
              {edit && kind !== "transfer" && (
                <Field label="Art" htmlFor="tx-kind">
                  <Select id="tx-kind" {...form.register("kind")}><option value="expense">Ausgabe</option><option value="income">Einnahme</option><option value="refund">Rückerstattung</option></Select>
                </Field>
              )}
              <Field label="Notiz" htmlFor="tx-note"><Textarea id="tx-note" rows={2} {...form.register("note")} /></Field>
            </div>
          </details>
          <Button type="submit" size="lg" className="w-full" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Speichern</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Öffnet den Dialog automatisch über ?neu=ausgabe|einnahme|umbuchung (Quick Actions, PWA-Shortcuts). */
export function TransactionLauncher(props: { accounts: AccountOpt[]; categories: CategoryOpt[]; today: string; children?: React.ReactNode }) {
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const neu = sp.get("neu");
  const kindFromUrl = neu === "einnahme" ? "income" : neu === "umbuchung" ? "transfer" : neu === "ausgabe" ? "expense" : null;
  const [state, setState] = useState<{ open: boolean; kind: "expense" | "income" | "transfer"; edit: TxEdit | null }>({ open: false, kind: "expense", edit: null });
  const isOpen = state.open || kindFromUrl !== null;
  const kind = kindFromUrl ?? state.kind;
  useEffect(() => {
    const handler = (e: Event) => {
      const d = (e as CustomEvent).detail as { kind?: "expense" | "income" | "transfer"; edit?: TxEdit };
      setState({ open: true, kind: d.kind ?? "expense", edit: d.edit ?? null });
    };
    window.addEventListener("mynivo:tx", handler);
    return () => window.removeEventListener("mynivo:tx", handler);
  }, []);
  return (
    <>
      {props.children}
      <TransactionDialog {...props} open={isOpen} initialKind={kind} edit={state.edit}
        onOpenChange={(o) => {
          setState((s) => ({ ...s, open: o, edit: o ? s.edit : null }));
          if (!o && kindFromUrl) router.replace(path, { scroll: false });
        }} />
    </>
  );
}

export function openTx(detail: { kind?: "expense" | "income" | "transfer"; edit?: TxEdit }) {
  window.dispatchEvent(new CustomEvent("mynivo:tx", { detail }));
}
