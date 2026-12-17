import "server-only";
import { scopeFilter, type AppContext } from "@/lib/server/context";

export type Recipe = {
  id: string; title: string; servings: number; prep_minutes: number | null; instructions: string | null; is_favorite: boolean;
  est_cost_cents: number | null; tags: string[]; ingredients: { name: string; quantity: number | null; unit: string | null }[];
};

export async function loadRecipes(ctx: AppContext): Promise<Recipe[]> {
  const { data } = await scopeFilter(ctx.supabase.from("recipes").select("id, title, servings, prep_minutes, instructions, is_favorite, est_cost_cents, tags, recipe_ingredients(name, quantity, unit, position)"), ctx)
    .order("is_favorite", { ascending: false }).order("title");
  return (data ?? []).map((r) => ({
    ...r, est_cost_cents: r.est_cost_cents === null ? null : Number(r.est_cost_cents),
    ingredients: [...(r.recipe_ingredients ?? [])].sort((a, b) => a.position - b.position).map((i) => ({ name: i.name, quantity: i.quantity === null ? null : Number(i.quantity), unit: i.unit })),
  }));
}
