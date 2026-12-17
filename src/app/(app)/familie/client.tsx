"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cake, ChevronRight, Luggage, Pencil, Plus, Trash2, Users, Baby } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { RowMenu, useDelete } from "@/components/forms/row-actions";
import { Avatar } from "@/components/shell/avatar";
import { ageOn, daysUntilBirthday, diffDays, formatDate } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { deleteTrip, saveChild, saveTrip } from "./actions";

export type ChildRow = {
  id: string; first_name: string; birthday: string | null; color: string; institution_type: string | null; institution_name: string | null;
  class_name: string | null; allowance_cents: number | null; allowance_interval: string | null; balance_cents?: number; points?: number; notes?: string | null;
};
type Trip = { id: string; title: string; destination: string | null; starts_on: string; ends_on: string; budget_cents: number | null; notes: string | null };
type Member = { id: string; name: string; color: string; role: string; me: boolean };

export const INSTITUTION_LABEL: Record<string, string> = { none: "–", daycare: "Krippe/Kita", kindergarten: "Kindergarten", school: "Schule" };
const CHILD_COLORS = ["#F59E0B", "#10B981", "#3B82F6", "#EC4899", "#8B5CF6", "#14B8A6", "#EF4444"];

export function FamilyView({ today, scope, canManage, members, childList, trips }: {
  today: string; scope: "me" | "family"; canManage: boolean; members: Member[]; childList: ChildRow[]; trips: Trip[];
}) {
  const birthdays = [
    ...childList.filter((c) => c.birthday).map((c) => ({ name: c.first_name, birthday: c.birthday!, color: c.color })),
  ].map((b) => ({ ...b, days: daysUntilBirthday(b.birthday, today), turns: ageOn(b.birthday, today) + (daysUntilBirthday(b.birthday, today) === 0 ? 0 : 1) }))
    .sort((a, b) => a.days - b.days);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Users className="size-4 text-primary" /> Mitglieder</CardTitle>
            <Button asChild size="sm" variant="ghost"><Link href="/einstellungen/haushalt">Verwalten</Link></Button>
          </CardHeader>
          <ul className="px-5 pb-5">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2">
                <Avatar name={m.name} color={m.color} size={36} />
                <div className="min-w-0 flex-1"><p className="truncate font-medium">{m.name}{m.me && <span className="font-normal text-muted"> (du)</span>}</p></div>
                <Badge>{m.role}</Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2"><Baby className="size-4 text-primary" /> Kinder</CardTitle>
            {canManage && <ChildDialog />}
          </CardHeader>
          <div className="px-5 pb-5">
            {!childList.length ? (
              <EmptyState icon={Baby} title="Keine Kinderprofile" text="Kinder brauchen kein eigenes Konto: Stundenplan, Termine, Wunschliste und Taschengeld verwaltet ihr hier." />
            ) : !canManage ? (
              <p className="text-[13px] text-muted">Kinderprofile sind nur für Erwachsene im Haushalt sichtbar.</p>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {childList.map((c) => (
                  <li key={c.id}>
                    <Link href={`/familie/kind/${c.id}`} className="flex items-center gap-3 rounded-2xl border border-line p-3 transition hover:bg-field">
                      <Avatar name={c.first_name} color={c.color} size={40} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{c.first_name}</p>
                        <p className="truncate text-[12px] text-muted">
                          {c.birthday ? `${ageOn(c.birthday, today)} Jahre` : "Alter unbekannt"}
                          {c.institution_type && c.institution_type !== "none" ? ` · ${c.institution_name || INSTITUTION_LABEL[c.institution_type]}` : ""}
                        </p>
                        {(c.balance_cents || c.points) ? <p className="text-[12px] num text-muted">{formatCents(c.balance_cents ?? 0)}{c.points ? ` · ${c.points} Punkte` : ""}</p> : null}
                      </div>
                      <ChevronRight className="size-4 text-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {birthdays.length > 0 && (
        <Card className="p-5">
          <h3 className="mb-3 flex items-center gap-2 font-medium"><Cake className="size-4 text-primary" /> Nächste Geburtstage</h3>
          <ul className="flex flex-wrap gap-2">
            {birthdays.slice(0, 6).map((b) => (
              <li key={b.name + b.birthday} className={cn("flex items-center gap-2 rounded-full px-3 py-1.5 text-[13px]", b.days === 0 ? "bg-primary text-primary-fg" : "bg-field")}>
                <span className="size-2 rounded-full" style={{ background: b.color }} />
                {b.name} wird {b.turns} · {b.days === 0 ? "heute 🎉" : b.days === 1 ? "morgen" : `in ${b.days} Tagen`}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Trips trips={trips} today={today} scope={scope} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Kinderprofil-Formular
// ---------------------------------------------------------------------------
export function ChildFields({ c, s }: { c?: ChildRow; s: ActionResult | null }) {
  const [color, setColor] = useState(c?.color ?? CHILD_COLORS[0]);
  const [inst, setInst] = useState(c?.institution_type ?? "none");
  return (
    <>
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Vorname" htmlFor="c-n" error={fieldError(s, "first_name")}><Input id="c-n" name="first_name" defaultValue={c?.first_name} required /></Field>
        <Field label="Geburtstag" htmlFor="c-b" error={fieldError(s, "birthday")}><Input id="c-b" type="date" name="birthday" defaultValue={c?.birthday ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Einrichtung" htmlFor="c-i"><Select id="c-i" name="institution_type" value={inst} onChange={(e) => setInst(e.target.value)}>
          {Object.entries(INSTITUTION_LABEL).map(([k, v]) => <option key={k} value={k}>{k === "none" ? "Keine" : v}</option>)}
        </Select></Field>
        {inst !== "none" && <Field label="Name der Einrichtung" htmlFor="c-in"><Input id="c-in" name="institution_name" defaultValue={c?.institution_name ?? ""} /></Field>}
      </div>
      {inst === "school" && <Field label="Klasse" htmlFor="c-k"><Input id="c-k" name="class_name" defaultValue={c?.class_name ?? ""} placeholder="z. B. 3b" /></Field>}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Taschengeld" htmlFor="c-a" error={fieldError(s, "allowance")}><Input id="c-a" name="allowance" inputMode="decimal" className="num" defaultValue={c ? centsToInput(c.allowance_cents) : ""} placeholder="0,00" /></Field>
        <Field label="Rhythmus" htmlFor="c-ai"><Select id="c-ai" name="allowance_interval" defaultValue={c?.allowance_interval ?? "monthly"}><option value="weekly">wöchentlich</option><option value="monthly">monatlich</option></Select></Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-[13px] font-medium text-muted">Farbe im Kalender</legend>
        <input type="hidden" name="color" value={color} />
        <div className="flex flex-wrap gap-2">
          {CHILD_COLORS.map((x) => <button key={x} type="button" aria-label={`Farbe ${x}`} aria-pressed={color === x} onClick={() => setColor(x)}
            className={cn("size-8 rounded-full ring-offset-2 ring-offset-[var(--card)]", color === x && "ring-2 ring-[var(--fg)]")} style={{ background: x }} />)}
        </div>
      </fieldset>
      <Field label="Notizen" htmlFor="c-x" hint="z. B. Allergien, Kinderarzt, Schuhgröße"><Textarea id="c-x" name="notes" rows={2} defaultValue={c?.notes ?? ""} /></Field>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

function ChildDialog() {
  const router = useRouter();
  return (
    <FormDialog title="Kind hinzufügen" description="Kinder brauchen kein eigenes Login." action={saveChild as (p: ActionResult | null, fd: FormData) => Promise<ActionResult>} openParam="kind"
      onDone={(r) => { const id = r.ok ? (r.data as { id?: string } | undefined)?.id : undefined; if (id) router.push(`/familie/kind/${id}`); }}
      trigger={<Button size="sm"><Plus /> Kind</Button>}>
      {(s) => <ChildFields s={s} />}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------
// Reisen
// ---------------------------------------------------------------------------
function TripFields({ t, s, scope }: { t?: Trip; s: ActionResult | null; scope: "me" | "family" }) {
  return (
    <>
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Titel" htmlFor="t-t" error={fieldError(s, "title")}><Input id="t-t" name="title" defaultValue={t?.title} required placeholder="Sommerurlaub" /></Field>
        <Field label="Ziel" htmlFor="t-d"><Input id="t-d" name="destination" defaultValue={t?.destination ?? ""} placeholder="Ostsee" /></Field>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Von" htmlFor="t-s" error={fieldError(s, "starts_on")}><Input id="t-s" type="date" name="starts_on" defaultValue={t?.starts_on} required /></Field>
        <Field label="Bis" htmlFor="t-e" error={fieldError(s, "ends_on")}><Input id="t-e" type="date" name="ends_on" defaultValue={t?.ends_on} required /></Field>
        <Field label="Budget" htmlFor="t-b" error={fieldError(s, "budget")}><Input id="t-b" name="budget" inputMode="decimal" className="num" defaultValue={t ? centsToInput(t.budget_cents) : ""} /></Field>
      </div>
      <Field label="Notizen & Packliste" htmlFor="t-n"><Textarea id="t-n" name="notes" rows={4} defaultValue={t?.notes ?? ""} placeholder={"Reisepässe prüfen\nSonnencreme"} /></Field>
      {!t && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

function Trips({ trips, today, scope }: { trips: Trip[]; today: string; scope: "me" | "family" }) {
  const [edit, setEdit] = useState<Trip | null>(null);
  const del = useDelete();
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2"><Luggage className="size-4 text-primary" /> Reisen</CardTitle>
        <FormDialog title="Reise planen" action={saveTrip} openParam="reise" trigger={<Button size="sm" variant="secondary"><Plus /> Reise</Button>}>
          {(s) => <TripFields s={s} scope={scope} />}
        </FormDialog>
      </CardHeader>
      <div className="px-5 pb-5">
        {!trips.length ? <p className="text-[13px] text-muted">Keine anstehenden Reisen.</p> : (
          <ul className="divide-y divide-line">
            {trips.map((t) => {
              const until = diffDays(today, t.starts_on);
              return (
                <li key={t.id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{t.title}{t.destination && <span className="font-normal text-muted"> · {t.destination}</span>}</p>
                    <p className="text-[12px] text-muted num">
                      {formatDate(t.starts_on)} – {formatDate(t.ends_on)} · {until > 0 ? `noch ${until} Tage` : "läuft gerade"}
                      {t.budget_cents ? ` · Budget ${formatCents(t.budget_cents)}` : ""}
                    </p>
                    {t.notes && <p className="mt-1 line-clamp-2 whitespace-pre-line text-[13px] text-muted">{t.notes}</p>}
                  </div>
                  <RowMenu label={`Aktionen für ${t.title}`} items={[
                    { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(t) },
                    { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`Reise „${t.title}“ löschen?`, () => deleteTrip(t.id)) },
                  ]} />
                </li>
              );
            })}
          </ul>
        )}
      </div>
      {edit && <ControlledFormDialog title="Reise bearbeiten" action={saveTrip} onClose={() => setEdit(null)}>{(s) => <TripFields t={edit} s={s} scope={scope} />}</ControlledFormDialog>}
    </Card>
  );
}
