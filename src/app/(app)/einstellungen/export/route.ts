import { NextResponse } from "next/server";
import { getAppContext } from "@/lib/server/context";

/**
 * DSGVO-Datenexport (Art. 15/20): alle Datensätze, die dem Nutzer gehören, als JSON.
 * Läuft mit dem Nutzer-Client – RLS bleibt aktiv, fremde Daten können nicht enthalten sein.
 */
const OWNER_TABLES = [
  "accounts", "budgets", "calendars", "debt_payments", "debts", "documents", "events", "expected_income",
  "fuel_entries", "goals", "habits", "health_entries", "inventory", "maintenance_entries", "meal_plans",
  "medication_logs", "medications", "mood_entries", "notes", "products", "recipes", "recurring_transactions",
  "savings_goals", "shopping_lists", "shopping_receipts", "tasks", "transaction_categories", "transactions", "trips", "vehicles",
] as const;
const USER_TABLES = ["dashboard_layouts", "expense_splits", "goal_updates", "habit_entries", "household_members", "notifications"] as const;
const CREATED_BY_TABLES = ["children", "child_ledger", "household_chores"] as const;
const CHILD_TABLES = [
  { table: "shopping_items", fk: "list_id", parent: "shopping_lists" },
  { table: "recipe_ingredients", fk: "recipe_id", parent: "recipes" },
  { table: "subtasks", fk: "task_id", parent: "tasks" },
  { table: "milestones", fk: "goal_id", parent: "goals" },
] as const;

const PAGE = 1000;
const MAX_ROWS = 50_000;

export async function GET() {
  const ctx = await getAppContext();
  const sb = ctx.supabase;
  const { data: allowed } = await sb.rpc("check_rate_limit", { p_key: "data-export", p_max: 5, p_window_seconds: 3600 });
  if (allowed === false) return NextResponse.json({ error: "Zu viele Exporte. Bitte später erneut versuchen." }, { status: 429 });

  // Generischer Lader mit Paginierung (Tabellennamen stammen aus festen Listen oben)
  const load = async (table: string, column: string, values: string | string[]) => {
    const rows: Record<string, unknown>[] = [];
    for (let from = 0; from < MAX_ROWS; from += PAGE) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- dynamische, feste Tabellenliste
      let q = (sb.from as any)(table).select("*");
      q = Array.isArray(values) ? q.in(column, values) : q.eq(column, values);
      const { data, error } = await q.range(from, from + PAGE - 1);
      if (error || !data?.length) break;
      rows.push(...data);
      if (data.length < PAGE) break;
    }
    return rows;
  };

  const out: Record<string, unknown> = {
    format: "mynivo-export@1",
    exported_at: new Date().toISOString(),
    user: { id: ctx.user.id, email: ctx.user.email, created_at: ctx.user.created_at },
    profile: ctx.profile,
    settings: ctx.settings,
  };
  const data: Record<string, Record<string, unknown>[]> = {};
  await Promise.all([
    ...OWNER_TABLES.map(async (t) => { data[t] = await load(t, "owner_id", ctx.user.id); }),
    ...USER_TABLES.map(async (t) => { data[t] = await load(t, "user_id", ctx.user.id); }),
    ...CREATED_BY_TABLES.map(async (t) => { data[t] = await load(t, "created_by", ctx.user.id); }),
  ]);
  await Promise.all(CHILD_TABLES.map(async ({ table, fk, parent }) => {
    const ids = (data[parent] ?? []).map((r) => r.id as string);
    const rows: Record<string, unknown>[] = [];
    for (let i = 0; i < ids.length; i += 200) rows.push(...await load(table, fk, ids.slice(i, i + 200)));
    data[table] = rows;
  }));
  out.data = Object.fromEntries(Object.entries(data).sort(([a], [b]) => a.localeCompare(b)));
  out.note = "Dateien (Dokumente, Profilbild) sind nicht enthalten. Lade sie einzeln im Bereich Dokumente herunter.";

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mynivo-export-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
