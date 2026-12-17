import { getAppContext, scopeFilter } from "@/lib/server/context";
import { addDays, fromISO, todayIn } from "@/lib/dates";
import { loadRecipes } from "./load";
import { MealPlanner, type Meal } from "./client";

export const metadata = { title: "Essensplanung" };

export default async function MealsPage({ searchParams }: PageProps<"/essen">) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const today = todayIn(ctx.settings.timezone);
  const ref = typeof sp.woche === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.woche) ? sp.woche : today;
  const dow = fromISO(ref).getUTCDay();
  const weekStart = addDays(ref, -((dow - ctx.settings.week_start + 7) % 7));
  const [{ data: meals }, recipes, { data: lists }] = await Promise.all([
    scopeFilter(ctx.supabase.from("meal_plans").select("id, plan_date, slot, recipe_id, title, servings"), ctx).gte("plan_date", weekStart).lte("plan_date", addDays(weekStart, 6)),
    loadRecipes(ctx),
    scopeFilter(ctx.supabase.from("shopping_lists").select("id, name"), ctx).eq("archived", false).order("created_at"),
  ]);
  return (
    <MealPlanner weekStart={weekStart} today={today} meals={(meals ?? []) as Meal[]} recipes={recipes} lists={lists ?? []} canWrite={ctx.scope === "me" || ctx.level >= 2} />
  );
}
