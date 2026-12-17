import { addDays, todayIn } from "@/lib/dates";
import { expandAll } from "@/lib/calendar/recurrence";
import { widgetAllowed, widgetDef } from "@/lib/widgets";
import { fetchFinance } from "./finance";
import { familyOf, sharedOrMine, type DataParams, type DB } from "./params";

export type LayoutWidget = { id?: string; widget_type: string; position: number; size: "sm" | "md" | "lg" | "xl"; hidden: boolean };

export async function fetchLayout(sb: DB, p: DataParams): Promise<{ layoutId: string | null; widgets: LayoutWidget[]; householdDefaults: string[] | null }> {
  const fam = familyOf(p);
  let q = sb.from("dashboard_layouts").select("id, dashboard_widgets(id, widget_type, position, size, hidden)").eq("user_id", p.userId);
  q = fam ? q.eq("household_id", fam!) : q.is("household_id", null);
  // Eigenes Layout und Haushalts-Standard gleichzeitig laden (ein Roundtrip statt zwei)
  const [{ data }, { data: hh }] = await Promise.all([
    q.maybeSingle(),
    fam ? sb.from("households").select("dashboard_defaults").eq("id", fam!).single() : Promise.resolve({ data: null }),
  ]);
  const householdDefaults = Array.isArray(hh?.dashboard_defaults) && hh.dashboard_defaults.length ? (hh.dashboard_defaults as string[]) : null;
  const scope = fam ? "family" : "me";
  const widgets = ((data?.dashboard_widgets ?? []) as LayoutWidget[])
    .filter((w) => {
      const d = widgetDef(w.widget_type);
      return widgetAllowed(d, scope) && p.enabledModules.includes(d!.module);
    })
    .sort((a, b) => a.position - b.position);
  return { layoutId: data?.id ?? null, widgets, householdDefaults };
}

/** Lädt nur die Daten, die die sichtbaren Widgets benötigen. */
export async function fetchDashboardData(sb: DB, p: DataParams, types: string[]) {
  const fam = familyOf(p);
  const today = todayIn(p.timezone);
  const has = (prefix: string) => types.some((t) => t.startsWith(prefix));
  const want = (t: string) => types.includes(t);

  // Finanzen parallel zu allen anderen Abfragen laden (keine Wartekaskade)
  const financePromise = has("finance.") || want("family.budget") || want("family.savings") ? fetchFinance(sb, p) : Promise.resolve(null);

  // Gemeinsam + eigene private Einträge (privat liefert RLS nur der Besitzerin)
  const scoped = <T extends { or: (f: string) => T; is: (c: string, v: null) => T }>(q: T) =>
    fam ? q.or(sharedOrMine(fam)) : q.is("household_id", null);

  const needEvents = want("org.today") || want("org.week") || want("family.kids") || want("org.birthdays");
  const [finance, eventsRes, tasksRes, listRes, healthRes, moodRes, mealsRes, childrenRes] = await Promise.all([
    financePromise,
    needEvents
      ? sb.from("events").select("id,title,starts_at,ends_at,all_day,rrule,exdates,category,calendar_id,child_id,location, calendar:calendars!inner(name,color,household_id)")
                    .or(`rrule.not.is.null,and(starts_at.lte.${addDays(today, 8)}T23:59:59Z,ends_at.gte.${today}T00:00:00Z)`)
          .limit(500)
      : Promise.resolve({ data: null }),
    want("org.tasks") || want("org.overdue") || want("family.chores")
      ? scoped(sb.from("tasks").select("id,title,due_at,priority,status,assignee_id,chore_id").neq("status", "done")).order("due_at", { ascending: true, nullsFirst: false }).limit(50)
      : Promise.resolve({ data: null }),
    want("org.shopping")
      ? scoped(sb.from("shopping_lists").select("id,name, shopping_items(id,name,quantity,unit,checked)").eq("archived", false)).order("position").limit(1)
      : Promise.resolve({ data: null }),
    has("health.")
      ? sb.from("health_entries").select("metric,value,value2,recorded_on").eq("owner_id", p.userId).gte("recorded_on", addDays(today, -60)).order("recorded_at", { ascending: false }).limit(500)
      : Promise.resolve({ data: null }),
    (want("health.checkin") || want("health.mood"))
      ? sb.from("mood_entries").select("entry_date,mood,energy,stress,sleep_quality").eq("owner_id", p.userId).gte("entry_date", addDays(today, -13)).order("entry_date")
      : Promise.resolve({ data: null }),
    want("family.meals")
      ? scoped(sb.from("meal_plans").select("id,plan_date,slot,title,recipe:recipes(title)")).gte("plan_date", today).lte("plan_date", addDays(today, 6)).order("plan_date")
      : Promise.resolve({ data: null }),
    want("org.birthdays") && fam
      ? sb.from("children").select("id,first_name,birthday").eq("household_id", fam)
      : Promise.resolve({ data: null }),
  ]);

  const from = new Date(`${today}T00:00:00Z`);
  // Termine: gemeinsamer Kalender + eigene private (andere Haushalte ausblenden)
  const evs = (eventsRes.data ?? []).filter((e) => {
    const hh = (e as unknown as { calendar: { household_id: string | null } }).calendar.household_id;
    return hh === null || hh === fam;
  });
  const occ = evs.length ? expandAll(evs as never[], new Date(from.getTime() - 86400000), new Date(from.getTime() + 8 * 86400000)) : [];

  return {
    today,
    finance,
    // ISO-Strings statt Date: der Bestand wird als JSON auf dem Gerät gespeichert
    occurrences: occ.map((o) => ({ ...o, start: o.start.toISOString(), end: o.end.toISOString() })) as unknown as {
      key: string; start: string; end: string;
      event: { id: string; title: string; all_day: boolean; category: string; child_id: string | null; location: string | null; calendar: { name: string; color: string } };
    }[],
    tasks: tasksRes.data ?? [],
    shopping: (listRes.data?.[0] ?? null) as null | { id: string; name: string; shopping_items: { id: string; name: string; quantity: number; unit: string | null; checked: boolean }[] },
    health: healthRes.data ?? [],
    moods: moodRes.data ?? [],
    meals: (mealsRes.data ?? []) as unknown as { id: string; plan_date: string; slot: string; title: string | null; recipe: { title: string } | null }[],
    children: childrenRes.data ?? [],
  };
}

export type DashboardData = Awaited<ReturnType<typeof fetchDashboardData>>;
