import { getAppContext } from "@/lib/server/context";
import { loadRecipes } from "../load";
import { RecipeList } from "../client";

export const metadata = { title: "Rezepte" };

export default async function RecipesPage() {
  const ctx = await getAppContext();
  return <RecipeList recipes={await loadRecipes(ctx)} scope={ctx.scope} canWrite={ctx.scope === "me" || ctx.level >= 2} />;
}
