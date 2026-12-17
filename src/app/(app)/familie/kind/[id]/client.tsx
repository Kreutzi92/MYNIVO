"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Coins, ExternalLink, Gift, GraduationCap, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { formatCents } from "@/lib/money";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { ChildFields, INSTITUTION_LABEL, type ChildRow } from "../../client";
import {
  addLedger, addTimetable, addWish, deleteChild, deleteLedger, deleteTimetable, deleteWish, fulfillWish, reserveWish, saveChild,
} from "../../actions";

type TT = { id: string; weekday: number; starts: string; ends: string; subject: string; room: string | null };
type Wish = { id: string; title: string; price_cents: number | null; link: string | null; occasion: string | null; reserved_by: string | null; fulfilled: boolean };
type Ledger = { id: string; kind: "allowance" | "reward" | "spend" | "savings"; amount_cents: number; points: number; reason: string | null; created_by: string | null; created_at: string };
type Ev = { key: string; title: string; start: string; all_day: boolean; date: string; location: string | null };

const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const LEDGER_LABEL: Record<Ledger["kind"], string> = { allowance: "Taschengeld", reward: "Belohnung", spend: "Ausgabe", savings: "Gespart" };
type Tab = "overview" | "timetable" | "wishes" | "money";

export function ChildDetail({ child, today, tz, meId, names, timetable, wishes, ledger, events }: {
  child: ChildRow & { notes: string | null }; today: string; tz: string; meId: string; names: Record<string, string>;
  timetable: TT[]; wishes: Wish[]; ledger: Ledger[]; events: Ev[];
}) {
  const [tab, setTab] = useState<Tab>("overview");
  const [edit, setEdit] = useState(false);
  const del = useDelete();
  const router = useRouter();
  const balance = ledger.reduce((s, l) => s + l.amount_cents, 0);
  const points = ledger.reduce((s, l) => s + l.points, 0);
  const isoDow = ((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
  const todayLessons = timetable.filter((t) => t.weekday === isoDow);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented label="Bereich" value={tab} onChange={setTab} options={[
          { value: "overview", label: "Übersicht" }, { value: "timetable", label: "Stundenplan" },
          { value: "wishes", label: "Wünsche" }, { value: "money", label: "Taschengeld" },
        ]} />
        <RowMenu label={`Aktionen für ${child.first_name}`} items={[
          { icon: <Pencil />, text: "Profil bearbeiten", onSelect: () => setEdit(true) },
          { icon: <Trash2 />, text: "Profil löschen", danger: true, onSelect: () => del(`Profil von ${child.first_name} mit Stundenplan, Wünschen und Taschengeld löschen?`, async () => { const r = await deleteChild(child.id); if (r.ok) router.push("/familie"); return r; }) },
        ]} />
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-5">
            <div className="grid grid-cols-2 gap-4 text-[14px]">
              <Info label="Einrichtung" value={child.institution_type && child.institution_type !== "none" ? `${child.institution_name || INSTITUTION_LABEL[child.institution_type]}${child.class_name ? ` · Klasse ${child.class_name}` : ""}` : "–"} />
              <Info label="Taschengeld" value={child.allowance_cents ? `${formatCents(child.allowance_cents)} ${child.allowance_interval === "weekly" ? "pro Woche" : "pro Monat"}` : "–"} />
              <Info label="Kontostand" value={formatCents(balance)} />
              <Info label="Punkte" value={String(points)} />
            </div>
            {child.notes && <p className="mt-4 whitespace-pre-line rounded-xl bg-field p-3 text-[13px]">{child.notes}</p>}
          </Card>
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-2"><GraduationCap className="size-4 text-primary" /> Heute</CardTitle></CardHeader>
            <div className="px-5 pb-5">
              {!todayLessons.length ? <p className="text-[13px] text-muted">Heute keine Einträge im Stundenplan.</p> : (
                <ul className="space-y-1 text-[14px]">{todayLessons.map((t) => <li key={t.id} className="flex gap-3"><span className="w-24 text-muted num">{t.starts}–{t.ends}</span>{t.subject}{t.room && <span className="text-muted">· {t.room}</span>}</li>)}</ul>
              )}
            </div>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="flex items-center gap-2"><CalendarDays className="size-4 text-primary" /> Nächste Termine</CardTitle></CardHeader>
            <div className="px-5 pb-5">
              {!events.length ? <p className="text-[13px] text-muted">Keine Termine in den nächsten 30 Tagen. Im Kalender kannst du Termine einem Kind zuordnen.</p> : (
                <ul className="divide-y divide-line">
                  {events.map((e) => (
                    <li key={e.key} className="flex gap-3 py-2 text-[14px]">
                      <span className="w-32 shrink-0 text-muted num">{new Date(e.start).toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: tz })}{!e.all_day && `, ${new Date(e.start).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: tz })}`}</span>
                      <span className="min-w-0 flex-1 truncate">{e.title}{e.location && <span className="text-muted"> · {e.location}</span>}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === "timetable" && <Timetable childId={child.id} timetable={timetable} />}
      {tab === "wishes" && <Wishes childId={child.id} wishes={wishes} meId={meId} names={names} />}
      {tab === "money" && <Money child={child} ledger={ledger} balance={balance} points={points} names={names} tz={tz} />}

      {edit && (
        <ControlledFormDialog title="Profil bearbeiten" action={saveChild as (p: ActionResult | null, fd: FormData) => Promise<ActionResult>} onClose={() => setEdit(false)}>
          {(s) => <ChildFields c={child} s={s} />}
        </ControlledFormDialog>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return <div><p className="text-[12px] text-muted">{label}</p><p className="font-medium num">{value}</p></div>;
}

function Timetable({ childId, timetable }: { childId: string; timetable: TT[] }) {
  const [pending, run] = useRun();
  const days = timetable.some((t) => t.weekday > 5) ? 7 : 5;
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>Stundenplan</CardTitle>
        <FormDialog title="Stunde hinzufügen" action={addTimetable} trigger={<Button size="sm"><Plus /> Eintrag</Button>}>
          {(s) => (
            <>
              <input type="hidden" name="child_id" value={childId} />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fach / Aktivität" htmlFor="tt-s" error={fieldError(s, "subject")}><Input id="tt-s" name="subject" required placeholder="Mathe, Fußball …" /></Field>
                <Field label="Tag" htmlFor="tt-w"><Select id="tt-w" name="weekday" defaultValue="1">{WEEKDAYS.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}</Select></Field>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label="Beginn" htmlFor="tt-b" error={fieldError(s, "starts")}><Input id="tt-b" type="time" name="starts" defaultValue="08:00" required /></Field>
                <Field label="Ende" htmlFor="tt-e" error={fieldError(s, "ends")}><Input id="tt-e" type="time" name="ends" defaultValue="08:45" required /></Field>
                <Field label="Raum" htmlFor="tt-r"><Input id="tt-r" name="room" /></Field>
              </div>
              <SubmitButton className="w-full">Hinzufügen</SubmitButton>
            </>
          )}
        </FormDialog>
      </CardHeader>
      <div className="overflow-x-auto px-5 pb-5">
        {!timetable.length ? <EmptyState icon={GraduationCap} title="Noch leer" text="Schulstunden, Kita-Zeiten oder Hobbys – wiederkehrend pro Wochentag." /> : (
          <div className="grid min-w-[560px] gap-2" style={{ gridTemplateColumns: `repeat(${days}, minmax(0, 1fr))` }}>
            {WEEKDAYS.slice(0, days).map((w, i) => (
              <div key={w}>
                <p className="mb-2 text-center text-[12px] font-medium text-muted">{w.slice(0, 2)}</p>
                <ul className="space-y-1.5">
                  {timetable.filter((t) => t.weekday === i + 1).map((t) => (
                    <li key={t.id} className="group relative rounded-xl bg-field p-2 text-[12px]">
                      <p className="font-medium">{t.subject}</p>
                      <p className="text-muted num">{t.starts}–{t.ends}{t.room ? ` · ${t.room}` : ""}</p>
                      <button type="button" aria-label={`${t.subject} am ${w} löschen`} disabled={pending} onClick={() => run(deleteTimetable(t.id))}
                        className="absolute right-1 top-1 grid size-6 place-items-center rounded-md text-muted opacity-0 hover:bg-card focus:opacity-100 group-hover:opacity-100"><Trash2 className="size-3.5" /></button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

function Wishes({ childId, wishes, meId, names }: { childId: string; wishes: Wish[]; meId: string; names: Record<string, string> }) {
  const [pending, run] = useRun();
  const del = useDelete();
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle className="flex items-center gap-2"><Gift className="size-4 text-primary" /> Wunschliste</CardTitle>
        <FormDialog title="Wunsch hinzufügen" action={addWish} trigger={<Button size="sm"><Plus /> Wunsch</Button>}>
          {(s) => (
            <>
              <input type="hidden" name="child_id" value={childId} />
              <Field label="Wunsch" htmlFor="w-t" error={fieldError(s, "title")}><Input id="w-t" name="title" required /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Preis ca." htmlFor="w-p" error={fieldError(s, "price")}><Input id="w-p" name="price" inputMode="decimal" className="num" /></Field>
                <Field label="Anlass" htmlFor="w-o"><Input id="w-o" name="occasion" placeholder="Geburtstag, Weihnachten" /></Field>
              </div>
              <Field label="Link" htmlFor="w-l" error={fieldError(s, "link")}><Input id="w-l" name="link" type="url" placeholder="https://" /></Field>
              <SubmitButton className="w-full">Speichern</SubmitButton>
            </>
          )}
        </FormDialog>
      </CardHeader>
      <div className="px-5 pb-5">
        {!wishes.length ? <EmptyState icon={Gift} title="Keine Wünsche" text="Reserviert Geschenke, damit nichts doppelt gekauft wird." /> : (
          <ul className="divide-y divide-line">
            {wishes.map((w) => (
              <li key={w.id} className={cn("flex items-center gap-3 py-3", w.fulfilled && "opacity-60")}>
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium", w.fulfilled && "line-through")}>{w.title}
                    {w.link && <a href={w.link} target="_blank" rel="noopener noreferrer" className="ml-1.5 inline-flex text-muted hover:text-primary" aria-label={`Link zu ${w.title}`}><ExternalLink className="size-3.5" /></a>}
                  </p>
                  <p className="text-[12px] text-muted num">{[w.price_cents !== null ? formatCents(w.price_cents) : null, w.occasion].filter(Boolean).join(" · ") || "\u00a0"}</p>
                </div>
                {w.reserved_by && !w.fulfilled && <Badge tone="info">{w.reserved_by === meId ? "von dir reserviert" : `reserviert: ${names[w.reserved_by] ?? "jemand"}`}</Badge>}
                {!w.fulfilled && !w.reserved_by && <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(reserveWish(w.id, true))}>Reservieren</Button>}
                <RowMenu label={`Aktionen für ${w.title}`} items={[
                  ...(w.reserved_by === meId && !w.fulfilled ? [{ icon: <Gift />, text: "Reservierung aufheben", onSelect: () => run(reserveWish(w.id, false)) }] : []),
                  { icon: <Star />, text: w.fulfilled ? "Wieder offen" : "Als erfüllt markieren", onSelect: () => run(fulfillWish(w.id, !w.fulfilled)) },
                  { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del("Wunsch löschen?", () => deleteWish(w.id)) },
                ]} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Money({ child, ledger, balance, points, names, tz }: { child: ChildRow; ledger: Ledger[]; balance: number; points: number; names: Record<string, string>; tz: string }) {
  const [pending, run] = useRun();
  const [kind, setKind] = useState<Ledger["kind"]>("allowance");
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
      <Card className="p-5">
        <p className="text-[12px] text-muted">Kontostand</p>
        <p className={cn("text-[28px] font-semibold tracking-tight num", balance < 0 && "text-danger")}>{formatCents(balance)}</p>
        <p className="mt-1 flex items-center gap-1.5 text-[13px] text-muted"><Star className="size-4 text-warning" /> {points} Punkte</p>
        <FormDialog title="Buchen" description={`für ${child.first_name}`} action={addLedger} trigger={<Button className="mt-4 w-full"><Coins /> Buchen</Button>}>
          {(s) => (
            <>
              <input type="hidden" name="child_id" value={child.id} />
              <Field label="Art" htmlFor="l-k"><Select id="l-k" name="kind" value={kind} onChange={(e) => setKind(e.target.value as Ledger["kind"])}>
                {Object.entries(LEDGER_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Betrag" htmlFor="l-a" error={fieldError(s, "amount")}><Input id="l-a" name="amount" inputMode="decimal" className="num" defaultValue={kind === "allowance" && child.allowance_cents ? (child.allowance_cents / 100).toFixed(2).replace(".", ",") : ""} placeholder="0,00" /></Field>
                <Field label="Punkte" htmlFor="l-p" hint={kind === "reward" ? "z. B. für Hausarbeiten" : undefined}><Input id="l-p" name="points" type="number" className="num" /></Field>
              </div>
              <Field label="Grund" htmlFor="l-r"><Input id="l-r" name="reason" placeholder={kind === "spend" ? "z. B. Comic" : kind === "reward" ? "Zimmer aufgeräumt" : ""} /></Field>
              {(kind === "spend" || kind === "savings") && <p className="text-[12px] text-muted">Wird vom Kontostand abgezogen.</p>}
              <SubmitButton className="w-full">Buchen</SubmitButton>
            </>
          )}
        </FormDialog>
      </Card>
      <Card>
        <CardHeader><CardTitle>Verlauf</CardTitle></CardHeader>
        <div className="px-5 pb-5">
          {!ledger.length ? <p className="text-[13px] text-muted">Noch keine Buchungen.</p> : (
            <ul className="divide-y divide-line">
              {ledger.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px]">{LEDGER_LABEL[l.kind]}{l.reason ? ` · ${l.reason}` : ""}</p>
                    <p className="text-[12px] text-muted">{new Date(l.created_at).toLocaleDateString("de-DE", { timeZone: tz })}{l.created_by && names[l.created_by] ? ` · ${names[l.created_by]}` : ""}</p>
                  </div>
                  <div className="text-right text-[14px] num">
                    {l.amount_cents !== 0 && <p className={l.amount_cents < 0 ? "text-danger" : "text-success"}>{formatCents(l.amount_cents, "EUR", { sign: true })}</p>}
                    {l.points !== 0 && <p className="text-[12px] text-muted">{l.points > 0 ? "+" : ""}{l.points} P.</p>}
                  </div>
                  <Button size="iconSm" variant="ghost" aria-label="Buchung entfernen" disabled={pending} onClick={() => confirm("Buchung entfernen?") && run(deleteLedger(l.id))}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
