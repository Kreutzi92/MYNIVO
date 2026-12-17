"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import {
  ChevronLeft, ChevronRight, Plus, MoreHorizontal, Upload, Download, Repeat, MapPin, Pencil, Trash2, Users, Clock, Bell, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { ControlledFormDialog } from "@/components/forms/dialogs";
import { VisibilityField } from "@/components/forms/visibility-field";
import { addDays } from "@/lib/dates";
import { zonedParts, zonedToUtc } from "@/lib/tz";
import { freeSlots, parseRRule } from "@/lib/calendar/recurrence";
import { cn } from "@/lib/utils";
import type { BusySlot, CalEvent } from "@/lib/server/calendar";
import { deleteEvent, importIcs, moveEvent, saveCalendar, saveEvent, deleteCalendar } from "./actions";
import { invalidateAppData } from "@/lib/data/query-client";

export type View = "month" | "week" | "day" | "agenda";
type Cal = { id: string; name: string; color: string; shared: boolean; writable: boolean; is_default: boolean; virtual?: boolean };
type Member = { id: string; name: string; color: string | null };
type Child = { id: string; first_name: string; color: string };

const VIEW_PARAM: Record<View, string> = { month: "monat", week: "woche", day: "tag", agenda: "liste" };
const CATEGORIES: Record<string, string> = {
  appointment: "Termin", doctor: "Arzt", kids: "Kinder", work: "Arbeit", shift: "Schicht", vacation: "Urlaub",
  birthday: "Geburtstag", family: "Familie", couple: "Paarzeit", other: "Sonstiges",
};
const WEEKDAYS = ["So", "Mo", "Di", "Mi", "Do", "Fr", "Sa"];
const HOUR = 48; // px pro Stunde
const PX_MIN = HOUR / 60;

const dFmt = (s: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("de-DE", { timeZone: "UTC", ...o }).format(new Date(`${s}T12:00:00Z`));
const soft = (hex: string) => `${hex}24`;

export function CalendarView(props: {
  view: View; date: string; today: string; rangeStart: string; days: number; tz: string; weekStart: number;
  scope: "me" | "family"; includeMine: boolean; meId: string; hasHousehold: boolean;
  calendars: Cal[]; events: CalEvent[]; busy: BusySlot[]; holidays: { date: string; name: string }[]; members: Member[]; children: Child[];
}) {
  const { view, date, today, tz, calendars } = props;
  const router = useRouter();
  const sp = useSearchParams();
  const path = usePathname();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<null | { event?: CalEvent; date?: string; time?: string }>(null);
  const [detail, setDetail] = useState<CalEvent | null>(null);
  const [manage, setManage] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  // Schnellaktion „Termin erstellen“
  const neu = sp.get("neu") === "termin";
  const [handledNeu, setHandledNeu] = useState(false);
  if (neu && !handledNeu) { setHandledNeu(true); setEditing({ date: today }); }
  useEffect(() => { if (neu) router.replace(`${path}?${new URLSearchParams([...sp.entries()].filter(([k]) => k !== "neu"))}`, { scroll: false }); }, [neu, path, router, sp]);

  const go = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) { if (v === null) p.delete(k); else p.set(k, v); }
    router.push(`${path}?${p}`, { scroll: false });
  };
  const step = (dir: -1 | 1) => {
    const n = view === "month" ? (() => { const [y, m] = date.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + dir, 1)); return d.toISOString().slice(0, 10); })()
      : addDays(date, dir * (view === "week" ? 7 : view === "day" ? 1 : 30));
    go({ datum: n });
  };

  const events = props.events.filter((e) => !hidden.has(e.calendar_id));
  const title = view === "month" ? dFmt(date, { month: "long", year: "numeric" })
    : view === "day" ? dFmt(date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    : `${dFmt(props.rangeStart, { day: "numeric", month: "short" })} – ${dFmt(addDays(props.rangeStart, props.days - 1), { day: "numeric", month: "short", year: "numeric" })}`;
  const memberName = (id: string) => props.members.find((m) => m.id === id)?.name ?? "Mitglied";
  const holidayMap = new Map(props.holidays.map((h) => [h.date, h.name]));
  const writable = calendars.filter((c) => c.writable);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" aria-label="Zurück" onClick={() => step(-1)}><ChevronLeft /></Button>
          <Button variant="secondary" size="sm" onClick={() => go({ datum: null })}>Heute</Button>
          <Button variant="ghost" size="icon" aria-label="Weiter" onClick={() => step(1)}><ChevronRight /></Button>
        </div>
        <h2 className="min-w-0 flex-1 truncate text-[17px] font-semibold tracking-tight" aria-live="polite">{title}</h2>
        <Segmented label="Ansicht" size="sm" value={view} onChange={(v) => go({ ansicht: VIEW_PARAM[v] })}
          options={[{ value: "day", label: "Tag" }, { value: "week", label: "Woche" }, { value: "month", label: "Monat" }, { value: "agenda", label: "Liste" }]} />
        <Dropdown>
          <DropdownTrigger className="grid size-9 place-items-center rounded-xl text-muted hover:bg-field" aria-label="Weitere Kalenderaktionen"><MoreHorizontal className="size-4" /></DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => setManage(true)}><Pencil /> Kalender verwalten</DropdownItem>
            <DropdownItem onSelect={() => setImportOpen(true)}><Upload /> ICS importieren</DropdownItem>
            {calendars.filter((c) => !c.virtual).map((c) => <DropdownItem key={c.id} asChild><a href={`/kalender/export?kalender=${c.id}`} download><Download /> {c.name} exportieren</a></DropdownItem>)}
          </DropdownContent>
        </Dropdown>
        {writable.length > 0 && <Button size="sm" onClick={() => setEditing({ date: view === "month" || view === "agenda" ? today : date })}><Plus /> Termin</Button>}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {calendars.map((c) => {
          const off = hidden.has(c.id);
          return (
            <button key={c.id} type="button" aria-pressed={!off} onClick={() => setHidden((h) => { const n = new Set(h); if (off) n.delete(c.id); else n.add(c.id); return n; })}
              className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] transition", off ? "bg-field text-muted" : "bg-card shadow-soft")}>
              <span className="size-2.5 rounded-full" style={{ background: off ? "var(--line)" : c.color }} />{c.name}
            </button>
          );
        })}
        {props.scope === "family" && (
          <button type="button" aria-pressed={props.includeMine} onClick={() => go({ privat: props.includeMine ? "0" : null })}
            className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px]", props.includeMine ? "bg-card shadow-soft" : "bg-field text-muted")}>
            Meine privaten Termine
          </button>
        )}
        {props.busy.length > 0 && <span className="inline-flex items-center gap-1.5 px-1 text-[12px] text-muted"><span className="busy-hatch size-2.5 rounded-sm" /> Belegt (ohne Details)</span>}
      </div>

      {calendars.length === 0 ? (
        <Card className="p-6 text-[14px] text-muted">Noch kein Kalender vorhanden. <button className="font-medium text-primary" onClick={() => setManage(true)}>Kalender anlegen</button></Card>
      ) : view === "month" ? (
        <MonthGrid {...props} events={events} holidayMap={holidayMap} onDay={(d) => go({ ansicht: "tag", datum: d })} onNew={(d) => writable.length && setEditing({ date: d })} onOpen={setDetail} />
      ) : view === "agenda" ? (
        <Agenda {...props} events={events} holidayMap={holidayMap} onOpen={setDetail} />
      ) : (
        <TimeGrid {...props} events={events} holidayMap={holidayMap} memberName={memberName}
          onNew={(d, t) => writable.length && setEditing({ date: d, time: t })} onOpen={setDetail} />
      )}

      {props.scope === "family" && <FreeTime {...props} events={events} />}

      {detail && <EventDetail e={detail} tz={tz} memberName={memberName} childList={props.children} calendars={calendars}
        onClose={() => setDetail(null)} onEdit={() => { setEditing({ event: detail }); setDetail(null); }} />}
      {editing && <EventDialog {...editing} calendars={writable} members={props.members} childList={props.children} tz={tz}
        hasHousehold={props.hasHousehold} scope={props.scope} onClose={() => setEditing(null)} />}
      {manage && <ManageCalendars calendars={calendars.filter((c) => !c.virtual)} scope={props.scope} onClose={() => setManage(false)} />}
      {importOpen && (
        <Dialog open onOpenChange={setImportOpen}>
          <DialogContent title="ICS-Datei importieren" description="Termine aus Google, Apple oder Outlook. Ein erneuter Import aktualisiert statt zu verdoppeln.">
            <ActionForm action={importIcs} className="space-y-4" onSuccess={() => setImportOpen(false)}>
              <Field label="In Kalender" htmlFor="ics-cal"><Select id="ics-cal" name="calendar_id">{writable.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
              <Field label="Datei (.ics)" htmlFor="ics-file"><Input id="ics-file" name="file" type="file" accept=".ics,text/calendar" required /></Field>
              <SubmitButton className="w-full">Importieren</SubmitButton>
            </ActionForm>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Monatsansicht
// ---------------------------------------------------------------------------
function MonthGrid({ rangeStart, days, date, today, events, tz, weekStart, holidayMap, onDay, onNew, onOpen }: {
  rangeStart: string; days: number; date: string; today: string; events: CalEvent[]; tz: string; weekStart: number;
  holidayMap: Map<string, string>; onDay: (d: string) => void; onNew: (d: string) => void; onOpen: (e: CalEvent) => void;
}) {
  const byDay = useMemo(() => {
    const m = new Map<string, CalEvent[]>();
    for (const e of events) {
      const s = zonedParts(e.start, tz).date;
      const endP = zonedParts(new Date(new Date(e.end).getTime() - 1), tz).date;
      for (let d = s; d <= endP && d < addDays(rangeStart, days); d = addDays(d, 1)) m.set(d, [...(m.get(d) ?? []), e]);
    }
    return m;
  }, [events, tz, rangeStart, days]);
  const month = date.slice(0, 7);
  return (
    <Card className="overflow-hidden">
      <div className="grid grid-cols-7 border-b border-line text-center text-[11px] font-medium text-muted">
        {Array.from({ length: 7 }, (_, i) => <div key={i} className="py-2">{WEEKDAYS[(weekStart + i) % 7]}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {Array.from({ length: days }, (_, i) => {
          const d = addDays(rangeStart, i);
          const list = (byDay.get(d) ?? []).sort((a, b) => Number(b.all_day) - Number(a.all_day) || a.start.localeCompare(b.start));
          const hol = holidayMap.get(d);
          return (
            <div key={d} className={cn("min-h-24 border-b border-r border-line p-1 text-left [&:nth-child(7n)]:border-r-0", d.slice(0, 7) !== month && "bg-field/40")}
              onDoubleClick={() => onNew(d)}>
              <button type="button" onClick={() => onDay(d)} aria-label={dFmt(d, { weekday: "long", day: "numeric", month: "long" })}
                className={cn("grid size-6 place-items-center rounded-full text-[12px] num", d === today ? "bg-primary font-semibold text-white" : d.slice(0, 7) !== month ? "text-muted" : "")}>
                {Number(d.slice(8))}
              </button>
              {hol && <p className="truncate px-1 text-[10px] text-danger">{hol}</p>}
              <div className="mt-0.5 space-y-0.5">
                {list.slice(0, 3).map((e) => (
                  <button key={e.key + d} type="button" onClick={() => onOpen(e)} className="block w-full truncate rounded-md px-1 py-0.5 text-left text-[11px]"
                    style={{ background: soft(e.color), borderLeft: `3px solid ${e.color}` }}>
                    {!e.all_day && <span className="text-muted num">{zonedParts(e.start, tz).time} </span>}{e.title}
                  </button>
                ))}
                {list.length > 3 && <button type="button" onClick={() => onDay(d)} className="px-1 text-[11px] text-muted">+{list.length - 3} weitere</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Tages-/Wochenraster mit Drag & Drop
// ---------------------------------------------------------------------------
type Seg = { e?: CalEvent; busy?: BusySlot; top: number; height: number; lane: number; lanes: number; startMin: number };

function layout(items: { startMin: number; endMin: number; e?: CalEvent; busy?: BusySlot }[]): Seg[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const out: Seg[] = [];
  let group: (Seg & { endMin: number })[] = [];
  let groupEnd = -1;
  const flush = () => { const lanes = Math.max(...group.map((g) => g.lane)) + 1; for (const g of group) out.push({ ...g, lanes }); group = []; };
  for (const it of sorted) {
    if (group.length && it.startMin >= groupEnd) flush();
    const used = new Set(group.filter((g) => g.endMin > it.startMin).map((g) => g.lane));
    let lane = 0; while (used.has(lane)) lane++;
    group.push({ ...it, lane, lanes: 1, top: it.startMin * PX_MIN, height: Math.max(20, (it.endMin - it.startMin) * PX_MIN) });
    groupEnd = Math.max(groupEnd, it.endMin);
  }
  if (group.length) flush();
  return out;
}

function TimeGrid({ rangeStart, days, today, events, busy, tz, holidayMap, memberName, onNew, onOpen }: {
  rangeStart: string; days: number; today: string; events: CalEvent[]; busy: BusySlot[]; tz: string;
  holidayMap: Map<string, string>; memberName: (id: string) => string; onNew: (d: string, t: string) => void; onOpen: (e: CalEvent) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState<number | null>(null);
  const [, start] = useTransition();
  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 7 * HOUR;
    const tick = () => setNow(zonedParts(new Date(), tz).minutes);
    tick();
    const t = setInterval(tick, 60000);
    return () => clearInterval(t);
  }, [tz]);

  const perDay = useMemo(() => Array.from({ length: days }, (_, i) => addDays(rangeStart, i)).map((d) => {
    const dayStart = zonedToUtc(d, "00:00", tz).getTime();
    const dayEnd = zonedToUtc(addDays(d, 1), "00:00", tz).getTime();
    const clip = (s: string, en: string) => {
      const a = Math.max(new Date(s).getTime(), dayStart), b = Math.min(new Date(en).getTime(), dayEnd);
      return b > a || (b === a && new Date(s).getTime() >= dayStart && new Date(s).getTime() < dayEnd) ? { startMin: (a - dayStart) / 60000, endMin: Math.max((b - dayStart) / 60000, (a - dayStart) / 60000 + 15) } : null;
    };
    const allDay = events.filter((e) => e.all_day && new Date(e.start).getTime() < dayEnd && new Date(e.end).getTime() > dayStart);
    const timed = events.filter((e) => !e.all_day).map((e) => ({ e, r: clip(e.start, e.end) })).filter((x) => x.r).map((x) => ({ ...x.r!, e: x.e }));
    const b = busy.filter((s) => !s.all_day).map((s) => ({ busy: s, r: clip(s.start, s.end) })).filter((x) => x.r).map((x) => ({ ...x.r!, busy: x.busy }));
    const busyAllDay = busy.filter((s) => s.all_day && new Date(s.start).getTime() < dayEnd && new Date(s.end).getTime() > dayStart);
    return { d, allDay, busyAllDay, segs: layout([...timed, ...b]) };
  }), [rangeStart, days, events, busy, tz]);

  const drop = (d: string, ev: React.DragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    const id = ev.dataTransfer.getData("text/mynivo-event");
    const grab = Number(ev.dataTransfer.getData("text/mynivo-offset") || 0);
    if (!id) return;
    const rect = ev.currentTarget.getBoundingClientRect();
    const min = Math.max(0, Math.min(24 * 60 - 15, Math.round(((ev.clientY - rect.top - grab) / PX_MIN) / 15) * 15));
    const t = `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
    start(async () => { const r = await moveEvent(id, zonedToUtc(d, t, tz).toISOString()); if (r.ok) { invalidateAppData(); toast.success(r.message!); } else toast.error(r.error); });
  };

  return (
    <Card className="overflow-hidden">
      <div className="grid border-b border-line" style={{ gridTemplateColumns: `3rem repeat(${days}, minmax(0,1fr))` }}>
        <div />
        {perDay.map(({ d, allDay, busyAllDay }) => (
          <div key={d} className="min-w-0 border-l border-line p-1">
            <p className={cn("text-center text-[12px]", d === today && "font-semibold text-primary")}>
              {dFmt(d, { weekday: "short" })} <span className="num">{Number(d.slice(8))}.</span>
            </p>
            {holidayMap.get(d) && <p className="truncate text-center text-[10px] text-danger">{holidayMap.get(d)}</p>}
            {allDay.map((e) => (
              <button key={e.key} type="button" onClick={() => onOpen(e)} className="mt-0.5 block w-full truncate rounded-md px-1 py-0.5 text-left text-[11px]"
                style={{ background: soft(e.color), borderLeft: `3px solid ${e.color}` }}>{e.title}</button>
            ))}
            {busyAllDay.map((s) => <p key={s.key} className="busy-hatch mt-0.5 truncate rounded-md px-1 py-0.5 text-[11px] text-muted">Belegt · {memberName(s.user_id)}</p>)}
          </div>
        ))}
      </div>
      <div ref={scroller} className="relative max-h-[65vh] overflow-y-auto">
        <div className="grid" style={{ gridTemplateColumns: `3rem repeat(${days}, minmax(0,1fr))`, height: 24 * HOUR }}>
          <div className="relative">
            {Array.from({ length: 24 }, (_, h) => <span key={h} className="absolute right-1.5 -translate-y-1/2 text-[10px] text-muted num" style={{ top: h * HOUR }}>{h ? `${h}:00` : ""}</span>)}
          </div>
          {perDay.map(({ d, segs }) => (
            <div key={d} className="relative border-l border-line" onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(d, e)}
              onClick={(e) => {
                if (e.target !== e.currentTarget) return;
                const min = Math.floor((e.nativeEvent.offsetY / PX_MIN) / 30) * 30;
                onNew(d, `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`);
              }}>
              {Array.from({ length: 24 }, (_, h) => <div key={h} className="pointer-events-none absolute inset-x-0 border-t border-line/60" style={{ top: h * HOUR }} />)}
              {d === today && now != null && <div className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-danger" style={{ top: now * PX_MIN }} aria-hidden />}
              {segs.map((s) => {
                const style = { top: s.top, height: s.height, left: `calc(${(s.lane / s.lanes) * 100}% + 2px)`, width: `calc(${100 / s.lanes}% - 4px)` };
                if (s.busy) return <div key={s.busy.key} className="busy-hatch absolute overflow-hidden rounded-md px-1 text-[10px] text-muted" style={style}>Belegt · {memberName(s.busy.user_id)}</div>;
                const e = s.e!;
                const drag = e.editable && !e.recurring;
                return (
                  <button key={e.key} type="button" draggable={drag} onClick={() => onOpen(e)}
                    onDragStart={(ev) => { ev.dataTransfer.setData("text/mynivo-event", e.id); ev.dataTransfer.setData("text/mynivo-offset", String(ev.nativeEvent.offsetY)); }}
                    className={cn("absolute overflow-hidden rounded-md px-1.5 py-0.5 text-left text-[11px] leading-tight", drag && "cursor-grab")}
                    style={{ ...style, background: soft(e.color), borderLeft: `3px solid ${e.color}` }}>
                    <span className="block truncate font-medium">{e.title}</span>
                    {s.height > 30 && <span className="block truncate text-muted num">{zonedParts(e.start, tz).time}–{zonedParts(e.end, tz).time}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Liste
// ---------------------------------------------------------------------------
function Agenda({ events, tz, today, holidayMap, rangeStart, days, onOpen }: {
  events: CalEvent[]; tz: string; today: string; holidayMap: Map<string, string>; rangeStart: string; days: number; onOpen: (e: CalEvent) => void;
}) {
  const groups = new Map<string, CalEvent[]>();
  for (const e of [...events].sort((a, b) => a.start.localeCompare(b.start))) {
    const d = zonedParts(e.start, tz).date < rangeStart ? rangeStart : zonedParts(e.start, tz).date;
    groups.set(d, [...(groups.get(d) ?? []), e]);
  }
  for (const [d] of holidayMap) if (d >= rangeStart && d < addDays(rangeStart, days) && !groups.has(d)) groups.set(d, []);
  const keys = [...groups.keys()].sort();
  if (!keys.length) return <Card className="p-6 text-[14px] text-muted">Keine Termine in den nächsten 30 Tagen.</Card>;
  return (
    <div className="space-y-3">
      {keys.map((d) => (
        <section key={d}>
          <h3 className={cn("mb-1 px-1 text-[12px] font-medium", d === today ? "text-primary" : "text-muted")}>
            {d === today ? "Heute · " : ""}{dFmt(d, { weekday: "long", day: "numeric", month: "long" })}{holidayMap.get(d) ? ` · ${holidayMap.get(d)}` : ""}
          </h3>
          {groups.get(d)!.length > 0 && (
            <Card className="divide-y divide-line">
              {groups.get(d)!.map((e) => (
                <button key={e.key} type="button" onClick={() => onOpen(e)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-field/50">
                  <span className="h-8 w-1 rounded-full" style={{ background: e.color }} />
                  <span className="w-20 shrink-0 text-[12px] text-muted num">{e.all_day ? "Ganztägig" : `${zonedParts(e.start, tz).time}–${zonedParts(e.end, tz).time}`}</span>
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{e.title}</span>{e.location && <span className="block truncate text-[12px] text-muted">{e.location}</span>}</span>
                  {e.recurring && <Repeat className="size-3.5 text-muted" aria-label="Serientermin" />}
                </button>
              ))}
            </Card>
          )}
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gemeinsame freie Zeit (nur Zeitfenster – private Details bleiben verborgen)
// ---------------------------------------------------------------------------
function FreeTime({ events, busy, today, tz, rangeStart, days }: { events: CalEvent[]; busy: BusySlot[]; today: string; tz: string; rangeStart: string; days: number }) {
  const from = zonedToUtc(today > rangeStart ? today : rangeStart, "00:00", tz);
  const end = zonedToUtc(addDays(rangeStart, days), "00:00", tz);
  const to = new Date(Math.min(end.getTime(), from.getTime() + 7 * 86400000));
  if (to <= from) return null;
  const nowT = nextQuarterHour();
  const slots = freeSlots(
    [...events.filter((e) => !e.all_day), ...busy.filter((b) => !b.all_day)].map((x) => ({ start: new Date(x.start), end: new Date(x.end) })),
    from < nowT ? nowT : from, to, 120, 9, 21, tz,
  ).slice(0, 6);
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Sparkles className="size-4 text-primary" /> Gemeinsame freie Zeit</CardTitle>
        <p className="text-[12px] text-muted">Mindestens 2 Stunden zwischen 9 und 21 Uhr, in denen niemand einen Termin hat.</p></CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {slots.length === 0 ? <p className="text-[13px] text-muted">Keine gemeinsamen Lücken im angezeigten Zeitraum.</p> : slots.map((s) => {
          const a = zonedParts(s.start, tz), b = zonedParts(s.end, tz);
          return <Badge key={s.start.toISOString()} tone="primary" className="px-3 py-1 text-[12px] num">{dFmt(a.date, { weekday: "short", day: "numeric", month: "numeric" })} · {a.time}–{b.time}</Badge>;
        })}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Detail & Bearbeiten
// ---------------------------------------------------------------------------
function EventDetail({ e, tz, memberName, childList, calendars, onClose, onEdit }: {
  e: CalEvent; tz: string; memberName: (id: string) => string; childList: Child[]; calendars: Cal[]; onClose: () => void; onEdit: () => void;
}) {
  const [pending, start] = useTransition();
  const del = (single: boolean) => start(async () => {
    const r = await deleteEvent(e.id, single ? e.date : undefined);
    if (r.ok) { invalidateAppData(); toast.success(r.message!); onClose(); } else toast.error(r.error);
  });
  const s = zonedParts(e.start, tz), en = zonedParts(new Date(new Date(e.end).getTime() - (e.all_day ? 1 : 0)), tz);
  const cal = calendars.find((c) => c.id === e.calendar_id);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={e.title} description={cal?.name}>
        <div className="space-y-3 text-[14px]">
          <p className="flex items-center gap-2"><Clock className="size-4 text-muted" />
            {e.all_day ? (s.date === en.date ? `${dFmt(s.date, { weekday: "long", day: "numeric", month: "long" })} · ganztägig` : `${dFmt(s.date, { day: "numeric", month: "short" })} – ${dFmt(en.date, { day: "numeric", month: "short" })}`)
              : `${dFmt(s.date, { weekday: "long", day: "numeric", month: "long" })} · ${s.time}–${en.time}`}
          </p>
          {e.recurring && <p className="flex items-center gap-2"><Repeat className="size-4 text-muted" /> {describeRRule(e.rrule!)}</p>}
          {e.location && <p className="flex items-center gap-2"><MapPin className="size-4 text-muted" /> {e.location}</p>}
          {e.attendee_ids.length > 0 && <p className="flex items-center gap-2"><Users className="size-4 text-muted" /> {e.attendee_ids.map(memberName).join(", ")}</p>}
          {e.child_id && <p className="flex items-center gap-2"><Users className="size-4 text-muted" /> Kind: {childList.find((c) => c.id === e.child_id)?.first_name}</p>}
          {e.reminder != null && <p className="flex items-center gap-2"><Bell className="size-4 text-muted" /> {reminderLabel(e.reminder)} vorher</p>}
          {e.link ? <p><Badge tone="warning">Automatisch aus Verträgen & Fahrzeugen</Badge></p> : <p><Badge>{CATEGORIES[e.category]}</Badge> {e.show_busy && <Badge tone="info">Im Haushalt als „belegt“ sichtbar</Badge>}</p>}
          {e.description && <p className="whitespace-pre-wrap text-muted">{e.description}</p>}
          {e.link && <Button size="sm" asChild><Link href={e.link} onClick={onClose}>Öffnen</Link></Button>}
          {e.editable && (
            <div className="flex flex-wrap gap-2 pt-2">
              <Button size="sm" onClick={onEdit}><Pencil /> Bearbeiten</Button>
              {e.recurring ? (
                <>
                  <Button size="sm" variant="outline" disabled={pending} onClick={() => del(true)}><Trash2 /> Nur diesen</Button>
                  <Button size="sm" variant="danger" disabled={pending} onClick={() => confirm("Die gesamte Serie löschen?") && del(false)}><Trash2 /> Ganze Serie</Button>
                </>
              ) : <Button size="sm" variant="danger" disabled={pending} onClick={() => confirm("Termin löschen?") && del(false)}><Trash2 /> Löschen</Button>}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function reminderLabel(m: number) {
  return m >= 1440 ? `${m / 1440} Tag${m >= 2880 ? "e" : ""}` : m >= 60 ? `${m / 60} Std.` : `${m} Min.`;
}
function describeRRule(r: string) {
  const p = parseRRule(r);
  const unit = { DAILY: ["Tag", "Tage"], WEEKLY: ["Woche", "Wochen"], MONTHLY: ["Monat", "Monate"], YEARLY: ["Jahr", "Jahre"] }[p.freq];
  let s = p.interval > 1 ? `Alle ${p.interval} ${unit[1]}` : { DAILY: "Täglich", WEEKLY: "Wöchentlich", MONTHLY: "Monatlich", YEARLY: "Jährlich" }[p.freq];
  if (p.byday?.length && p.freq === "WEEKLY") s += ` (${p.byday.map((d) => WEEKDAYS[d]).join(", ")})`;
  if (p.until) s += ` bis ${p.until.toLocaleDateString("de-DE", { timeZone: "UTC" })}`;
  if (p.count) s += `, ${p.count}×`;
  return s;
}

function EventDialog({ event: e, date, time, calendars, members, childList, tz, hasHousehold, onClose }: {
  event?: CalEvent; date?: string; time?: string; calendars: Cal[]; members: Member[]; childList: Child[]; tz: string;
  hasHousehold: boolean; scope: "me" | "family"; onClose: () => void;
}) {
  // Serien: immer Beginn/Ende der Serie bearbeiten, nicht das angeklickte Vorkommen
  const baseStart = e ? (e.recurring ? e.series_start : e.start) : null;
  const baseEnd = e ? (e.recurring ? e.series_end : e.end) : null;
  const startP = baseStart ? zonedParts(baseStart, tz) : null;
  const endP = baseEnd ? zonedParts(new Date(new Date(baseEnd).getTime() - (e!.all_day ? 1 : 0)), tz) : null;
  const rr = e?.rrule ? parseRRule(e.rrule) : null;
  const [calId, setCalId] = useState(e?.calendar_id ?? calendars.find((c) => c.is_default && (!c.shared))?.id ?? calendars[0]?.id ?? "");
  const [allDay, setAllDay] = useState(e?.all_day ?? false);
  const [repeat, setRepeat] = useState<string>(rr?.freq ?? "none");
  const cal = calendars.find((c) => c.id === calId);
  const t0 = time ?? "09:00";
  const t1 = time ? `${String(Math.min(23, Number(time.slice(0, 2)) + 1)).padStart(2, "0")}:${time.slice(3)}` : "10:00";
  const startDate = startP?.date ?? date ?? "";
  const endDate = endP?.date ?? date ?? "";

  return (
    <ControlledFormDialog title={e ? "Termin bearbeiten" : "Neuer Termin"} action={saveEvent} onClose={onClose} wide>
      {(s) => (
        <>
          {e && <input type="hidden" name="id" value={e.id} />}
          <Field label="Titel" htmlFor="ev-t" error={fieldError(s, "title")}><Input id="ev-t" name="title" defaultValue={e?.title} required autoFocus placeholder="z. B. Kinderarzt" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kalender" htmlFor="ev-c"><Select id="ev-c" name="calendar_id" value={calId} onChange={(x) => setCalId(x.target.value)}>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}{c.shared ? " (gemeinsam)" : ""}</option>)}</Select></Field>
            <Field label="Kategorie" htmlFor="ev-k"><Select id="ev-k" name="category" defaultValue={e?.category ?? "appointment"}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          </div>
          <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" name="all_day" checked={allDay} onChange={(x) => setAllDay(x.target.checked)} className="size-4 accent-[var(--primary)]" /> Ganztägig</label>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Beginn" htmlFor="ev-sd" error={fieldError(s, "start_time")}>
              <div className="flex gap-2"><Input id="ev-sd" type="date" name="start_date" defaultValue={startDate} required />{!allDay && <Input aria-label="Beginn Uhrzeit" type="time" name="start_time" defaultValue={startP?.time ?? t0} className="w-28" />}</div>
            </Field>
            <Field label="Ende" htmlFor="ev-ed" error={fieldError(s, "end_date")}>
              <div className="flex gap-2"><Input id="ev-ed" type="date" name="end_date" defaultValue={endDate} required />{!allDay && <Input aria-label="Ende Uhrzeit" type="time" name="end_time" defaultValue={endP?.time ?? t1} className="w-28" />}</div>
            </Field>
          </div>
          {e?.recurring && <p className="text-[12px] text-muted">Änderungen gelten für die gesamte Serie.</p>}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Wiederholen" htmlFor="ev-r"><Select id="ev-r" name="repeat" value={repeat} onChange={(x) => setRepeat(x.target.value)}>
              <option value="none">Nie</option><option value="DAILY">Täglich</option><option value="WEEKLY">Wöchentlich</option><option value="MONTHLY">Monatlich</option><option value="YEARLY">Jährlich</option>
            </Select></Field>
            {repeat !== "none" && <Field label="Intervall" htmlFor="ev-i"><Input id="ev-i" name="interval" type="number" min={1} max={99} defaultValue={rr?.interval ?? 1} /></Field>}
            {repeat !== "none" && <Field label="Endet am" htmlFor="ev-u" error={fieldError(s, "until")} hint="optional"><Input id="ev-u" name="until" type="date" defaultValue={rr?.until ? rr.until.toISOString().slice(0, 10) : ""} /></Field>}
          </div>
          {repeat === "WEEKLY" && (
            <fieldset className="flex flex-wrap gap-1.5"><legend className="mb-1 text-[13px] font-medium">An diesen Tagen</legend>
              {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                <label key={d} className="cursor-pointer"><input type="checkbox" name="byday" value={d} defaultChecked={rr?.byday?.includes(d)} className="peer sr-only" />
                  <span className="grid size-9 place-items-center rounded-full bg-field text-[12px] peer-checked:bg-primary peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-primary">{WEEKDAYS[d]}</span></label>
              ))}
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Ort" htmlFor="ev-l"><Input id="ev-l" name="location" defaultValue={e?.location ?? ""} /></Field>
            <Field label="Erinnerung" htmlFor="ev-rem"><Select id="ev-rem" name="reminder" defaultValue={e?.reminder != null ? String(e.reminder) : ""}>
              <option value="">Keine</option><option value="10">10 Min. vorher</option><option value="30">30 Min. vorher</option><option value="60">1 Std. vorher</option><option value="1440">1 Tag vorher</option><option value="10080">1 Woche vorher</option>
            </Select></Field>
          </div>
          {cal?.shared && members.length > 0 && (
            <fieldset><legend className="mb-1 text-[13px] font-medium">Wer ist dabei?</legend>
              <div className="flex flex-wrap gap-2">{members.map((m) => (
                <label key={m.id} className="flex items-center gap-1.5 rounded-full bg-field px-3 py-1 text-[13px]"><input type="checkbox" name="attendee_ids" value={m.id} defaultChecked={e?.attendee_ids.includes(m.id)} className="accent-[var(--primary)]" />{m.name}</label>
              ))}</div>
            </fieldset>
          )}
          {cal?.shared && childList.length > 0 && (
            <Field label="Betrifft Kind" htmlFor="ev-ch"><Select id="ev-ch" name="child_id" defaultValue={e?.child_id ?? ""}><option value="">–</option>{childList.map((c) => <option key={c.id} value={c.id}>{c.first_name}</option>)}</Select></Field>
          )}
          {!cal?.shared && hasHousehold && (
            <label className="flex items-start gap-3 text-[14px]"><input type="checkbox" name="show_busy" defaultChecked={e?.show_busy ?? false} className="mt-1 size-4 accent-[var(--primary)]" />
              <span>Im Haushalt als „belegt“ anzeigen<span className="block text-[12px] text-muted">Andere sehen nur das Zeitfenster – keinen Titel, Ort oder Inhalt.</span></span></label>
          )}
          <Field label="Notiz" htmlFor="ev-d"><Textarea id="ev-d" name="description" rows={2} defaultValue={e?.description ?? ""} /></Field>
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </ControlledFormDialog>
  );
}


function ManageCalendars({ calendars, scope, onClose }: { calendars: Cal[]; scope: "me" | "family"; onClose: () => void }) {
  const [, start] = useTransition();
  const COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#3B82F6", "#EC4899", "#14B8A6", "#70757D"];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Kalender verwalten">
        <div className="space-y-4">
          <ul className="divide-y divide-line rounded-xl bg-field/50">
            {calendars.map((c) => (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2 text-[14px]">
                <span className="size-3 rounded-full" style={{ background: c.color }} />
                <span className="flex-1">{c.name}{c.shared && <span className="text-muted"> · gemeinsam</span>}</span>
                {c.writable && !c.is_default && <Button size="iconSm" variant="ghost" aria-label={`${c.name} löschen`} onClick={() => confirm(`Kalender „${c.name}“ mit allen Terminen löschen?`) && start(async () => { const r = await deleteCalendar(c.id); if (r.ok) { invalidateAppData(); toast.success(r.message!); } else toast.error(r.error); })}><Trash2 /></Button>}
              </li>
            ))}
          </ul>
          <ActionForm action={saveCalendar} className="space-y-3">
            {(s) => (
              <>
                <p className="text-[13px] font-medium">Neuer Kalender</p>
                <div className="grid grid-cols-[1fr_auto] gap-2">
                  <Field label="Name" htmlFor="cal-n" error={fieldError(s, "name")}><Input id="cal-n" name="name" required placeholder={scope === "family" ? "z. B. Schule" : "z. B. Arbeit"} /></Field>
                  <Field label="Farbe" htmlFor="cal-c"><Select id="cal-c" name="color" className="w-28">{COLORS.map((c, i) => <option key={c} value={c}>{["Indigo", "Grün", "Orange", "Rot", "Blau", "Pink", "Türkis", "Grau"][i]}</option>)}</Select></Field>
                </div>
                <VisibilityField scope={scope} />
                <SubmitButton className="w-full" variant="secondary">Kalender anlegen</SubmitButton>
              </>
            )}
          </ActionForm>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Jetzt, aufgerundet auf die nächste Viertelstunde (außerhalb des Renderns). */
function nextQuarterHour() {
  const q = 15 * 60000;
  return new Date(Math.ceil(Date.now() / q) * q);
}
