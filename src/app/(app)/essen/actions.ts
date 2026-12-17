"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDate, zMoneyOptional, zUuid } from "@/lib/validation";
import { guessCategory, parseItem } from "@/lib/shopping";

const done = (message?: string): ActionResult => { revalidatePath("/essen", "layout"); revalidatePath("/uebersicht"); return { ok: true, message }; };

/** Zutatenliste: eine Zeile je Zutat, z. B. „500 g Hackfleisch“ oder „2 Zwiebeln“. */
function parseIngredients(text: string) {
  return text.split("\n").map((l) => l.replace(/^[-*•\s]+/, "").trim()).filter(Boolean).slice(0, 80).map((l, i) => {
    const p = parseItem(l);
    return { name: (p?.name ?? l).slice(0, 120), quantity: p?.quantity ?? null, unit: p?.unit ?? null, position: i };
  });
}

const recipeSchema = z.object({
  id: zUuid.optional(),
  title: z.string().trim().min(1, "Wie heißt das Rezept?").max(160),
  servings: z.coerce.number().int().min(1, "Mindestens 1 Portion").max(50),
  prep_minutes: z.string().trim().optional().transform((v) => (v ? Number(v) : null)).pipe(z.number().int().min(0).max(1440).nullable()),
  ingredients: z.string().max(8000).optional(),
  instructions: z.string().trim().max(10000).optional(),
  est_cost: zMoneyOptional,
  tags: z.string().trim().max(300).optional(),
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveRecipe(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(recipeSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, ingredients, est_cost, tags, visibility, instructions, ...rest } = p.data;
  const row = { ...rest, instructions: instructions || null, est_cost_cents: est_cost ?? null, tags: [...new Set((tags ?? "").split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10) };
  let recipeId = id;
  if (id) {
    const { error } = await ctx.supabase.from("recipes").update(row).eq("id", id);
    if (error) return dbError(error);
  } else {
    const { data, error } = await ctx.supabase.from("recipes").insert({ ...row, ...ownership(ctx, visibility) }).select("id").single();
    if (error) return dbError(error);
    recipeId = data.id;
  }
  const list = parseIngredients(ingredients ?? "");
  if (id) {
    const { error } = await ctx.supabase.from("recipe_ingredients").delete().eq("recipe_id", id);
    if (error) return dbError(error);
  }
  if (list.length) {
    const { error } = await ctx.supabase.from("recipe_ingredients").insert(list.map((i) => ({ ...i, recipe_id: recipeId! })));
    if (error) return dbError(error);
  }
  return done("Rezept gespeichert.");
}

export async function deleteRecipe(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("recipes").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Rezept gelöscht.");
}
export async function toggleRecipeFavorite(id: string, fav: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("recipes").update({ is_favorite: fav }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export async function saveMeal(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    id: zUuid.optional(), plan_date: zDate, slot: z.enum(SLOTS),
    recipe_id: z.string().optional().transform((v) => v || null).pipe(zUuid.nullable()),
    title: z.string().trim().max(160).optional(), servings: z.coerce.number().int().min(1).max(50),
  }).refine((d) => d.recipe_id || d.title, { path: ["title"], message: "Rezept wählen oder Gericht eintragen." }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, title, ...rest } = p.data;
  const row = { ...rest, title: title || null };
  const { error } = id
    ? await ctx.supabase.from("meal_plans").update(row).eq("id", id)
    : await ctx.supabase.from("meal_plans").insert({ ...row, ...ownership(ctx) });
  return error ? dbError(error) : done("Eingeplant.");
}

export async function moveMeal(id: string, plan_date: string, slot: string): Promise<ActionResult> {
  const p = z.object({ id: zUuid, plan_date: zDate, slot: z.enum(SLOTS) }).safeParse({ id, plan_date, slot });
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("meal_plans").update({ plan_date: p.data.plan_date, slot: p.data.slot }).eq("id", p.data.id);
  return error ? dbError(error) : done();
}

export async function deleteMeal(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("meal_plans").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

/** Alle Mahlzeiten der Vorwoche in diese Woche kopieren (ohne Duplikate pro Tag+Mahlzeit). */
export async function copyPreviousWeek(weekStart: string): Promise<ActionResult> {
  const d = zDate.safeParse(weekStart);
  if (!d.success) return { ok: false, error: "Ungültiges Datum" };
  const ctx = await getAppContext();
  const shift = (s: string, n: number) => { const t = new Date(`${s}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
  const filter = <Q extends { is: (c: string, v: null) => Q; eq: (c: string, v: string) => Q }>(q: Q) => ctx.scope === "family" && ctx.householdId ? q.eq("household_id", ctx.householdId) : q.is("household_id", null);
  const [{ data: prev }, { data: cur }] = await Promise.all([
    filter(ctx.supabase.from("meal_plans").select("plan_date, slot, recipe_id, title, servings")).gte("plan_date", shift(d.data, -7)).lte("plan_date", shift(d.data, -1)),
    filter(ctx.supabase.from("meal_plans").select("plan_date, slot")).gte("plan_date", d.data).lte("plan_date", shift(d.data, 6)),
  ]);
  const taken = new Set((cur ?? []).map((m) => `${m.plan_date}|${m.slot}`));
  const rows = (prev ?? []).map((m) => ({ ...m, plan_date: shift(m.plan_date, 7) })).filter((m) => !taken.has(`${m.plan_date}|${m.slot}`));
  if (!rows.length) return { ok: true, message: "Nichts zu kopieren." };
  const { error } = await ctx.supabase.from("meal_plans").insert(rows.map((r) => ({ ...r, ...ownership(ctx) })));
  return error ? dbError(error) : done(`${rows.length} Mahlzeiten übernommen.`);
}

/** Fehlende Zutaten (abzüglich Vorrat und offener Listeneinträge) auf eine Einkaufsliste setzen. */
export async function addMissingToList(from: string, to: string, listId: string): Promise<ActionResult> {
  const p = z.object({ from: zDate, to: zDate, listId: zUuid }).safeParse({ from, to, listId });
  if (!p.success) return { ok: false, error: "Bitte eine Einkaufsliste wählen." };
  const ctx = await getAppContext();
  const since = new Date().toISOString();
  const { data: n, error } = await ctx.supabase.rpc("add_missing_ingredients", {
    p_from: p.data.from, p_to: p.data.to, p_list: p.data.listId, p_household: ctx.scope === "family" ? ctx.householdId ?? undefined : undefined,
  });
  if (error) return dbError(error);
  // Kategorien nachziehen (die Datenbankfunktion kennt die Gang-Zuordnung nicht)
  const { data: added } = await ctx.supabase.from("shopping_items").select("id, name").eq("list_id", p.data.listId).eq("added_by", ctx.user.id).eq("category", "sonstiges").gte("created_at", since);
  await Promise.all((added ?? []).map((i) => { const c = guessCategory(i.name); return c !== "sonstiges" ? ctx.supabase.from("shopping_items").update({ category: c }).eq("id", i.id) : null; }));
  revalidatePath("/einkaufen", "layout");
  return n ? { ok: true, message: `${n} Zutat${n === 1 ? "" : "en"} auf die Liste gesetzt.` } : { ok: true, message: "Alles da – nichts fehlt." };
}
