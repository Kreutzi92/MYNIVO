"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, RotateCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Avatar } from "@/components/shell/avatar";
import { formatDate } from "@/lib/dates";
import { deleteChore, rotateChoreNow, saveChore } from "../actions";

type Member = { id: string; name: string; color: string | null; role: string };
type Chore = { id: string; name: string; category: string; frequency_days: number; next_due: string; points: number; rotation_member_ids: string[]; rotation_index: number };
const CAT: Record<string, string> = { cleaning: "Putzen", laundry: "Wäsche", trash: "Müll", bathroom: "Bad", kitchen: "Küche", shopping: "Einkauf", childcare: "Kinder", custom: "Sonstiges" };
const FREQ = [[1, "täglich"], [2, "alle 2 Tage"], [3, "alle 3 Tage"], [7, "wöchentlich"], [14, "alle 2 Wochen"], [30, "monatlich"]] as const;

function Fields({ c, members, today, s }: { c?: Chore; members: Member[]; today: string; s: Parameters<typeof fieldError>[0] }) {
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Hausarbeit" htmlFor="cn" error={fieldError(s, "name")}><Input id="cn" name="name" defaultValue={c?.name} placeholder="z. B. Bad putzen" required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bereich" htmlFor="cc"><Select id="cc" name="category" defaultValue={c?.category ?? "cleaning"}>{Object.entries(CAT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Field label="Rhythmus" htmlFor="cf"><Select id="cf" name="frequency_days" defaultValue={String(c?.frequency_days ?? 7)}>{FREQ.map(([d, l]) => <option key={d} value={d}>{l}</option>)}</Select></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nächstes Mal" htmlFor="cd"><Input id="cd" type="date" name="next_due" defaultValue={c?.next_due ?? today} required /></Field>
        <Field label="Punkte" htmlFor="cp"><Input id="cp" type="number" name="points" min={0} max={100} defaultValue={c?.points ?? 1} /></Field>
      </div>
      <fieldset>
        <legend className="mb-1 text-[13px] font-medium">Im Wechsel (Reihenfolge = Auswahl)</legend>
        <div className="flex flex-wrap gap-2">
          {members.filter((m) => m.role !== "guest").map((m) => (
            <label key={m.id} className="flex items-center gap-1.5 rounded-full bg-field px-3 py-1 text-[13px]">
              <input type="checkbox" name="rotation_member_ids" value={m.id} defaultChecked={c ? c.rotation_member_ids.includes(m.id) : true} className="accent-[var(--primary)]" />{m.name}
            </label>
          ))}
        </div>
      </fieldset>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function ChoreDialog({ members, today }: { members: Member[]; today: string }) {
  return (
    <FormDialog title="Hausarbeit hinzufügen" action={saveChore} trigger={<Button size="sm"><Plus /> Hausarbeit</Button>}>
      {(s) => <Fields members={members} today={today} s={s} />}
    </FormDialog>
  );
}

export function ChoreList({ chores, members, current, canEdit, today }: { chores: Chore[]; members: Member[]; current: Record<string, string | null>; canEdit: boolean; today: string }) {
  const [edit, setEdit] = useState<Chore | null>(null);
  const [pending, start] = useTransition();
  const name = (id?: string | null) => members.find((m) => m.id === id)?.name;
  const run = (p: Promise<{ ok: boolean; message?: string; error?: string }>) => start(async () => { const r = await p; if (r.ok) toast.success(r.message ?? "Erledigt."); else toast.error(r.error); });
  return (
    <>
      <Card className="divide-y divide-line">
        {chores.map((c) => {
          const active = c.rotation_member_ids.filter((id) => members.some((m) => m.id === id));
          const nowId = current[c.id];
          const nextId = active.length ? active[c.rotation_index % active.length] : null;
          return (
            <div key={c.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-medium">{c.name} <Badge>{CAT[c.category]}</Badge></p>
                <p className="text-[12px] text-muted">
                  {FREQ.find(([d]) => d === c.frequency_days)?.[1] ?? `alle ${c.frequency_days} Tage`} · nächstes Mal {c.next_due === today ? "heute" : formatDate(c.next_due)} · {c.points} Pkt.
                </p>
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
                  {nowId && <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-primary">Jetzt: {name(nowId)}</span>}
                  {nextId && <span className="inline-flex items-center gap-1 text-muted">Danach: <Avatar name={name(nextId) ?? "?"} size={16} /> {name(nextId)}</span>}
                  {!active.length && <span className="text-warning">Niemand im Wechsel</span>}
                </p>
              </div>
              {canEdit && (
                <div className="flex items-center">
                  <Button size="iconSm" variant="ghost" aria-label={`${c.name} jetzt erzeugen`} title="Jetzt als Aufgabe erzeugen" disabled={pending} onClick={() => run(rotateChoreNow(c.id))}><RotateCw /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={`${c.name} bearbeiten`} onClick={() => setEdit(c)}><Pencil /></Button>
                  <Button size="iconSm" variant="ghost" aria-label={`${c.name} entfernen`} onClick={() => confirm(`„${c.name}“ aus dem Plan entfernen?`) && run(deleteChore(c.id))}><Trash2 /></Button>
                </div>
              )}
            </div>
          );
        })}
      </Card>
      {edit && <ControlledFormDialog title="Hausarbeit bearbeiten" action={saveChore} onClose={() => setEdit(null)}>{(s) => <Fields c={edit} members={members} today={today} s={s} />}</ControlledFormDialog>}
    </>
  );
}
