import "server-only";
import { addDays, todayIn } from "@/lib/dates";
import { expandAll } from "@/lib/calendar/recurrence";
import { widgetDef } from "@/lib/widgets";
import { loadFinance } from "./finance";
import type { AppContext } from "./context";

export type LayoutWidget = { id?: string; widget_type: string; position: number; size: "sm" | "md" | "lg" | "xl"; hidden: boolean };

export async function loadLayout(ctx: AppContext): Promise<{ layoutId: string | null; widgets: LayoutWidget[]; householdDefaults: string[] | null }> {
  const fam = ctx.scope === "family" && ctx.householdId;
  let q = ctx.supabase.from("dashboard_layouts").select("id, dashboard_widgets(id, widget_type, position, size, hidden)").eq("user_id", ctx.user.id);
  q = fam ? q.eq("household_id", ctx.householdId!) : q.is("household_id", null);
  // Eigenes Layout und Haushalts-Standard gleichzeitig laden (ein Roundtrip statt zwei)
  const [{ data }, { data: hh }] = await Promise.all([
    q.maybeSingle(),
    fam ? ctx.supabase.from("households").select("dashboard_defaults").eq("id", ctx.householdId!).single() : Promise.resolve({ data: null }),
  ]);
  const householdDefaults = Array.isArray(hh?.dashboard_defaults) && hh.dashboard_defaults.length ? (hh.dashboard_defaults as string[]) : null;
  const scope = fam ? "family" : "me";
  const widgets = ((data?.dashboard_widgets ?? []) as LayoutWidget[])
    .filter((w) => {
      const d = widgetDef(w.widget_type);
      return d && d.scopes.includes(scope) && ctx.settings.enabled_modules.includes(d.module);
    })
    .sort((a, b) => a.position - b.position);
  return { layoutId: data?.id ?? null, widgets, householdDefaults };
}

/** Lädt nur die Daten, die die sichtbaren Widgets benötigen. */
export async function loadDashboardData(ctx: AppContext, types: string[]) {
  const sb = ctx.supabase;
  const fam = ctx.scope === "family" && ctx.householdId ? ctx.householdId : null;
  const today = todayIn(ctx.settings.timezone);
  const has = (prefix: string) => types.some((t) => t.startsWith(prefix));
  const want = (t: string) => types.includes(t);

  // Finanzen parallel zu allen anderen Abfragen laden (keine Wartekaskade)
  const financePromise = has("finance.") || want("family.budget") || want("family.savings") ? loadFinance(ctx) : Promise.resolve(null);

  const scoped = <T extends { eq: (c: string, v: string) => T; is: (c: string, v: null) => T }>(q: T) =>
    fam ? q.eq("household_id", fam) : q.is("household_id", null);

  const needEvents = want("org.today") || want("org.week") || want("family.kids") || want("org.birthdays");
  const [finance, eventsRes, tasksRes, listRes, healthRes, moodRes, mealsRes, childrenRes] = await Promise.all([
    financePromise,
    needEvents
      ? sb.from("events").select("id,title,starts_at,ends_at,all_day,rrule,exdates,category,calendar_id,child_id,location, calendar:calendars!inner(name,color,household_id)")
          .filter("calendar.household_id", fam ? "eq" : "is", fam ?? null)
          .or(`rrule.not.is.null,and(starts_at.lte.${addDays(today, 8)}T23:59:59Z,ends_at.gte.${today}T00:00:00Z)`)
          .limit(500)
      : Promise.resolve({ data: null }),
    want("org.tasks") || want("org.overdue") || want("family.chores")
      ? scoped(sb.from("tasks").select("id,title,due_at,priority,status,assignee_id,chore_id").neq("status", "done")).order("due_at", { ascending: true, nullsFirst: false }).limit(50)
      : Promise.resolve({ data: null }),
    want("org.shopping")
      ? scoped(sb.from("shopping_lists").select("id,name, shopping_items(id,name,quantity,unit,checked)").eq("archived", false)).order("position").limit(1)
      : Promise.resolve({ data: null }),
    has("health.") && !fam
      ? sb.from("health_entries").select("metric,value,value2,recorded_on").gte("recorded_on", addDays(today, -60)).order("recorded_at", { ascending: false }).limit(500)
      : Promise.resolve({ data: null }),
    (want("health.checkin") || want("health.mood")) && !fam
      ? sb.from("mood_entries").select("entry_date,mood,energy,stress,sleep_quality").gte("entry_date", addDays(today, -13)).order("entry_date")
      : Promise.resolve({ data: null }),
    want("family.meals")
      ? scoped(sb.from("meal_plans").select("id,plan_date,slot,title,recipe:recipes(title)")).gte("plan_date", today).lte("plan_date", addDays(today, 6)).order("plan_date")
      : Promise.resolve({ data: null }),
    want("org.birthdays") && fam
      ? sb.from("children").select("id,first_name,birthday").eq("household_id", fam)
      : Promise.resolve({ data: null }),
  ]);

  const from = new Date(`${today}T00:00:00Z`);
  const occ = eventsRes.data ? expandAll(eventsRes.data as never[], new Date(from.getTime() - 86400000), new Date(from.getTime() + 8 * 86400000)) : [];

  return {
    today,
    finance,
    occurrences: occ as unknown as {
      key: string; start: Date; end: Date;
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

export type DashboardData = Awaited<ReturnType<typeof loadDashboardData>>;
