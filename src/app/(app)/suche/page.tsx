import { Search } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDate } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { zonedParts } from "@/lib/tz";
import { SearchResults, type Hit } from "./client";

export const metadata = { title: "Suche" };

type Scope = "me" | "family";
const sc = (householdId: string | null): Scope => (householdId ? "family" : "me");

export default async function SearchPage({ searchParams }: PageProps<"/suche">) {
  const sp = await searchParams;
  const raw = typeof sp.q === "string" ? sp.q : "";
  // Zeichen entfernen, die die PostgREST-Filtersyntax stören würden
  const term = raw.replace(/[%,()"\\*]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const ctx = await getAppContext();
  const sb = ctx.supabase;
  const like = `%${term}%`;
  const N = 8;
  const hits: Hit[] = [];
  const hh = ctx.householdId;
  const own = (h: string | null) => h === null || h === hh; // nur privat + aktiver Haushalt

  if (term.length >= 2) {
    const tz = ctx.settings.timezone;
    const [tasks, notes, events, docs, recipes, items, goals, habits, vehicles, children, txs] = await Promise.all([
      sb.from("tasks").select("id,title,status,due_at,household_id").or(`title.ilike.${like},description.ilike.${like}`).order("updated_at", { ascending: false }).limit(N),
      sb.from("notes").select("id,title,body,household_id").or(`title.ilike.${like},body.ilike.${like}`).order("updated_at", { ascending: false }).limit(N),
      sb.from("events").select("id,title,starts_at,location,calendars(household_id)").or(`title.ilike.${like},location.ilike.${like},description.ilike.${like}`).order("starts_at", { ascending: false }).limit(N),
      sb.from("documents").select("id,title,category,household_id").or(`title.ilike.${like},tags.cs.{"${term}"}`).order("created_at", { ascending: false }).limit(N),
      sb.from("recipes").select("id,title,household_id").ilike("title", like).limit(N),
      sb.from("shopping_items").select("id,name,checked,list_id,shopping_lists(name,household_id)").ilike("name", like).order("created_at", { ascending: false }).limit(N),
      sb.from("goals").select("id,title,status,household_id").ilike("title", like).limit(N),
      sb.from("habits").select("id,name,household_id").ilike("name", like).eq("archived", false).limit(N),
      sb.from("vehicles").select("id,name,plate,household_id").or(`name.ilike.${like},plate.ilike.${like},model.ilike.${like}`).limit(N),
      sb.from("children").select("id,first_name,household_id").ilike("first_name", like).limit(N),
      sb.from("transactions").select("id,description,counterparty,amount_cents,kind,booked_on,accounts(household_id)").or(`description.ilike.${like},counterparty.ilike.${like}`).order("booked_on", { ascending: false }).limit(N),
    ]);

    for (const t of tasks.data ?? []) if (own(t.household_id)) hits.push({ group: "Aufgaben", id: t.id, title: t.title, meta: t.status === "done" ? "Erledigt" : t.due_at ? `fällig ${formatDate(zonedParts(t.due_at, tz).date)}` : "Offen", href: "/aufgaben", scope: sc(t.household_id) });
    for (const e of events.data ?? []) {
      const h = (e.calendars as { household_id: string | null } | null)?.household_id ?? null;
      if (!own(h)) continue;
      const d = zonedParts(e.starts_at, tz).date;
      hits.push({ group: "Termine", id: e.id, title: e.title, meta: [formatDate(d), e.location].filter(Boolean).join(" · "), href: `/kalender?datum=${d}&ansicht=tag`, scope: sc(h) });
    }
    for (const n of notes.data ?? []) if (own(n.household_id)) hits.push({ group: "Notizen", id: n.id, title: n.title || n.body.split("\n")[0].slice(0, 80) || "Notiz", meta: n.body.slice(0, 90), href: `/notizen?id=${n.id}`, scope: sc(n.household_id) });
    for (const d of docs.data ?? []) if (own(d.household_id)) hits.push({ group: "Dokumente", id: d.id, title: d.title, href: `/dokumente?q=${encodeURIComponent(d.title)}`, scope: sc(d.household_id) });
    for (const t of txs.data ?? []) {
      const h = (t.accounts as { household_id: string | null } | null)?.household_id ?? null;
      if (!own(h)) continue;
      const sign = t.kind === "expense" ? -1 : 1;
      hits.push({ group: "Buchungen", id: t.id, title: t.description || t.counterparty || "Buchung", meta: `${formatDate(t.booked_on)} · ${formatCents(sign * Math.abs(t.amount_cents))}`, href: `/finanzen/buchungen?q=${encodeURIComponent(term)}`, scope: sc(h) });
    }
    for (const i of items.data ?? []) {
      const l = i.shopping_lists as { name: string; household_id: string | null } | null;
      if (!own(l?.household_id ?? null)) continue;
      hits.push({ group: "Einkaufen", id: i.id, title: i.name, meta: `${l?.name ?? "Liste"}${i.checked ? " · erledigt" : ""}`, href: `/einkaufen/${i.list_id}`, scope: sc(l?.household_id ?? null) });
    }
    for (const r of recipes.data ?? []) if (own(r.household_id)) hits.push({ group: "Rezepte", id: r.id, title: r.title, href: `/essen/rezepte?id=${r.id}`, scope: sc(r.household_id) });
    for (const g of goals.data ?? []) if (own(g.household_id)) hits.push({ group: "Ziele", id: g.id, title: g.title, href: "/ziele", scope: sc(g.household_id) });
    for (const h of habits.data ?? []) if (own(h.household_id)) hits.push({ group: "Gewohnheiten", id: h.id, title: h.name, href: "/gewohnheiten", scope: sc(h.household_id) });
    for (const v of vehicles.data ?? []) if (own(v.household_id)) hits.push({ group: "Fahrzeuge", id: v.id, title: v.name, meta: v.plate ?? undefined, href: `/fahrzeuge/${v.id}`, scope: sc(v.household_id) });
    for (const c of children.data ?? []) if (c.household_id === hh) hits.push({ group: "Familie", id: c.id, title: c.first_name, href: `/familie/kind/${c.id}`, scope: "family" });
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Suche" subtitle="Aufgaben, Termine, Notizen, Dokumente, Buchungen und mehr" />
      <form role="search" action="/suche" className="relative mb-5">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input name="q" type="search" defaultValue={raw} placeholder="Wonach suchst du?" aria-label="Suchbegriff" className="h-12 pl-10 text-base" autoFocus enterKeyHint="search" />
      </form>
      {term.length < 2 ? (
        <p className="text-sm text-muted">Mindestens 2 Zeichen eingeben. Gesucht wird in deinem privaten Bereich und im aktiven Haushalt – nur in Inhalten, die du sehen darfst.</p>
      ) : hits.length ? (
        <SearchResults hits={hits} currentScope={ctx.scope} />
      ) : (
        <Card><EmptyState icon={Search} title={`Nichts gefunden für „${term}“`} text="Probiere einen anderen Begriff oder einen Teil des Wortes." /></Card>
      )}
    </div>
  );
}
