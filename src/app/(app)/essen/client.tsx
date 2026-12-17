"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Clock, Copy, Heart, Pencil, Plus, ShoppingCart, Trash2, UtensilsCrossed, Users } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { FormDialog, ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { notify, RowMenu, useDelete, useRun } from "@/components/forms/row-actions";
import { addDays, fromISO } from "@/lib/dates";
import { centsToInput, formatCents } from "@/lib/money";
import { formatQty } from "@/lib/shopping";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { addMissingToList, copyPreviousWeek, deleteMeal, deleteRecipe, moveMeal, saveMeal, saveRecipe, toggleRecipeFavorite } from "./actions";
import type { Recipe } from "./load";

export type Meal = { id: string; plan_date: string; slot: "breakfast" | "lunch" | "dinner" | "snack"; recipe_id: string | null; title: string | null; servings: number };
const SLOTS: { id: Meal["slot"]; label: string }[] = [{ id: "breakfast", label: "Frühstück" }, { id: "lunch", label: "Mittag" }, { id: "dinner", label: "Abend" }];
const SLOT_LABEL: Record<Meal["slot"], string> = { breakfast: "Frühstück", lunch: "Mittag", dinner: "Abend", snack: "Snack" };
const dayLabel = (d: string, opts: Intl.DateTimeFormatOptions) => fromISO(d).toLocaleDateString("de-DE", { ...opts, timeZone: "UTC" });

/** Menge für andere Portionenzahl umrechnen. */
function scaled(q: number | null, from: number, to: number) {
  return q === null ? null : Math.round(((q * to) / from) * 100) / 100;
}

export function MealPlanner({ weekStart, today, meals, recipes, lists, canWrite }: {
  weekStart: string; today: string; meals: Meal[]; recipes: Recipe[]; lists: { id: string; name: string }[]; canWrite: boolean;
}) {
  const router = useRouter();
  const path = usePathname();
  const [add, setAdd] = useState<{ date: string; slot: Meal["slot"] } | null>(null);
  const [edit, setEdit] = useState<Meal | null>(null);
  const [view, setView] = useState<Recipe | null>(null);
  const [listId, setListId] = useState(lists[0]?.id ?? "");
  const [drag, setDrag] = useState<string | null>(null);
  const [pending, run] = useRun();
  const [, start] = useTransition();
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const cost = meals.reduce((s, m) => {
    const r = m.recipe_id ? byId.get(m.recipe_id) : null;
    return s + (r?.est_cost_cents ? Math.round((r.est_cost_cents * m.servings) / r.servings) : 0);
  }, 0);
  const go = (w: string) => router.push(`${path}?woche=${w}`, { scroll: false });
  const end = addDays(weekStart, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" aria-label="Vorherige Woche" onClick={() => go(addDays(weekStart, -7))}><ChevronLeft /></Button>
          <Button size="sm" variant="secondary" onClick={() => go(today)}>Diese Woche</Button>
          <Button size="icon" variant="ghost" aria-label="Nächste Woche" onClick={() => go(addDays(weekStart, 7))}><ChevronRight /></Button>
          <h2 className="ml-2 text-[15px] font-semibold num">{dayLabel(weekStart, { day: "numeric", month: "short" })} – {dayLabel(end, { day: "numeric", month: "short", year: "numeric" })}</h2>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(copyPreviousWeek(weekStart))}><Copy /> Vorwoche übernehmen</Button>
            {lists.length > 0 && meals.some((m) => m.recipe_id) && (
              <div className="flex items-center gap-1 rounded-xl bg-field p-1">
                <Select aria-label="Einkaufsliste" value={listId} onChange={(e) => setListId(e.target.value)} className="h-8 w-auto border-0 bg-transparent text-[16px] lg:text-[13px]">
                  {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </Select>
                <Button size="sm" disabled={pending || !listId} onClick={() => run(addMissingToList(weekStart > today ? weekStart : today, end, listId))}><ShoppingCart /> Fehlendes einkaufen</Button>
              </div>
            )}
          </div>
        )}
      </div>
      {cost > 0 && <p className="text-[12px] text-muted num">Geschätzte Kosten diese Woche: {formatCents(cost)}</p>}

      <div className="overflow-x-auto pb-2">
        <div className="grid min-w-[760px] grid-cols-7 gap-2">
          {days.map((d) => (
            <div key={d} className={cn("rounded-2xl p-2", d === today ? "bg-primary-soft" : "bg-card shadow-soft")}>
              <p className={cn("mb-2 px-1 text-[12px] font-medium", d === today ? "text-primary" : "text-muted")}>{dayLabel(d, { weekday: "short", day: "numeric", month: "numeric" })}</p>
              <div className="space-y-2">
                {SLOTS.map((s) => {
                  const here = meals.filter((m) => m.plan_date === d && m.slot === s.id);
                  return (
                    <div key={s.id} className={cn("min-h-16 rounded-xl border border-dashed border-transparent p-1 transition", drag && "border-line")}
                      onDragOver={(e) => { if (drag) e.preventDefault(); }}
                      onDrop={(e) => { e.preventDefault(); if (drag) start(async () => { notify(await moveMeal(drag, d, s.id)); }); setDrag(null); }}>
                      <p className="px-1 text-[10px] uppercase tracking-wide text-muted">{s.label}</p>
                      {here.map((m) => {
                        const r = m.recipe_id ? byId.get(m.recipe_id) : null;
                        return (
                          <div key={m.id} draggable={canWrite} onDragStart={() => setDrag(m.id)} onDragEnd={() => setDrag(null)}
                            className="group mt-1 flex items-start gap-1 rounded-lg bg-field px-2 py-1.5 text-[12px]">
                            <button type="button" className="min-w-0 flex-1 text-left" onClick={() => (r ? setView(r) : canWrite && setEdit(m))}>
                              <span className="line-clamp-2 font-medium">{r?.title ?? m.title}</span>
                              <span className="text-[11px] text-muted">{m.servings} P.</span>
                            </button>
                            {canWrite && (
                              <RowMenu label={`Aktionen für ${r?.title ?? m.title}`} items={[
                                { icon: <Pencil />, text: "Ändern", onSelect: () => setEdit(m) },
                                { icon: <Trash2 />, text: "Entfernen", danger: true, onSelect: () => run(deleteMeal(m.id)) },
                              ]} />
                            )}
                          </div>
                        );
                      })}
                      {canWrite && (
                        <button type="button" onClick={() => setAdd({ date: d, slot: s.id })} aria-label={`${s.label} am ${dayLabel(d, { weekday: "long" })} planen`}
                          className="mt-1 grid h-7 w-full place-items-center rounded-lg text-muted opacity-60 transition hover:bg-field hover:opacity-100"><Plus className="size-3.5" /></button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      {!recipes.length && canWrite && (
        <Card><EmptyState icon={UtensilsCrossed} title="Tipp: Lege Rezepte an" text="Mit Rezepten berechnet MYNIVO Portionen, Kosten und setzt fehlende Zutaten direkt auf die Einkaufsliste."
          action={<Button asChild size="sm" variant="secondary"><Link href="/essen/rezepte?neu=rezept">Rezept anlegen</Link></Button>} /></Card>
      )}

      {add && (
        <ControlledFormDialog title={`${SLOT_LABEL[add.slot]} · ${dayLabel(add.date, { weekday: "long", day: "numeric", month: "long" })}`} action={saveMeal} onClose={() => setAdd(null)}>
          {(s) => <MealFields s={s} date={add.date} slot={add.slot} recipes={recipes} />}
        </ControlledFormDialog>
      )}
      {edit && (
        <ControlledFormDialog title="Mahlzeit ändern" action={saveMeal} onClose={() => setEdit(null)}>
          {(s) => <MealFields s={s} meal={edit} date={edit.plan_date} slot={edit.slot} recipes={recipes} />}
        </ControlledFormDialog>
      )}
      {view && <RecipeView r={view} onClose={() => setView(null)} />}
    </div>
  );
}

function MealFields({ s, meal, date, slot, recipes }: { s: ActionResult | null; meal?: Meal; date: string; slot: Meal["slot"]; recipes: Recipe[] }) {
  const [recipeId, setRecipeId] = useState(meal?.recipe_id ?? "");
  const r = recipes.find((x) => x.id === recipeId);
  return (
    <>
      {meal && <input type="hidden" name="id" value={meal.id} />}
      <input type="hidden" name="plan_date" value={date} />
      <input type="hidden" name="slot" value={slot} />
      {recipes.length > 0 && (
        <Field label="Rezept" htmlFor="m-r"><Select id="m-r" name="recipe_id" value={recipeId} onChange={(e) => setRecipeId(e.target.value)}>
          <option value="">Ohne Rezept (freier Eintrag)</option>
          {recipes.map((x) => <option key={x.id} value={x.id}>{x.is_favorite ? "♥ " : ""}{x.title}</option>)}
        </Select></Field>
      )}
      {!recipeId && <Field label="Gericht" htmlFor="m-t" error={fieldError(s, "title")}><Input id="m-t" name="title" defaultValue={meal?.title ?? ""} placeholder="z. B. Reste, Pizza bestellen" autoFocus /></Field>}
      <Field label="Portionen" htmlFor="m-s"><Input id="m-s" name="servings" type="number" min={1} max={50} defaultValue={meal?.servings ?? r?.servings ?? 2} key={recipeId} className="num" /></Field>
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function RecipeView({ r, onClose }: { r: Recipe; onClose: () => void }) {
  const [servings, setServings] = useState(r.servings);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={r.title} wide>
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-muted">
            {r.prep_minutes ? <span className="inline-flex items-center gap-1"><Clock className="size-4" /> {r.prep_minutes} Min.</span> : null}
            <span className="inline-flex items-center gap-2"><Users className="size-4" />
              <Button size="iconSm" variant="secondary" aria-label="Weniger Portionen" onClick={() => setServings((x) => Math.max(1, x - 1))}>−</Button>
              <span className="num font-medium text-fg">{servings} Portionen</span>
              <Button size="iconSm" variant="secondary" aria-label="Mehr Portionen" onClick={() => setServings((x) => Math.min(50, x + 1))}>+</Button>
            </span>
            {r.est_cost_cents ? <span className="num">≈ {formatCents(Math.round((r.est_cost_cents * servings) / r.servings))}</span> : null}
            {r.tags.map((t) => <Badge key={t}>#{t}</Badge>)}
          </div>
          {r.ingredients.length > 0 && (
            <section>
              <h4 className="mb-2 text-[13px] font-medium text-muted">Zutaten</h4>
              <ul className="grid gap-1 text-[14px] sm:grid-cols-2">
                {r.ingredients.map((i, n) => {
                  const q = scaled(i.quantity, r.servings, servings);
                  return <li key={n} className="flex gap-2"><span className="w-20 shrink-0 text-right text-muted num">{q !== null ? formatQty(q, i.unit) : ""}</span>{i.name}</li>;
                })}
              </ul>
            </section>
          )}
          {r.instructions && <section><h4 className="mb-2 text-[13px] font-medium text-muted">Zubereitung</h4><p className="whitespace-pre-line text-[14px] leading-relaxed">{r.instructions}</p></section>}
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Rezepte
// ---------------------------------------------------------------------------
function RecipeFields({ r, s, scope }: { r?: Recipe; s: ActionResult | null; scope: "me" | "family" }) {
  return (
    <>
      {r && <input type="hidden" name="id" value={r.id} />}
      <Field label="Titel" htmlFor="r-t" error={fieldError(s, "title")}><Input id="r-t" name="title" defaultValue={r?.title} required placeholder="Spaghetti Bolognese" /></Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Portionen" htmlFor="r-s" error={fieldError(s, "servings")}><Input id="r-s" name="servings" type="number" min={1} max={50} defaultValue={r?.servings ?? 4} className="num" required /></Field>
        <Field label="Minuten" htmlFor="r-m"><Input id="r-m" name="prep_minutes" type="number" min={0} defaultValue={r?.prep_minutes ?? ""} className="num" /></Field>
        <Field label="Kosten ca." htmlFor="r-c" error={fieldError(s, "est_cost")}><Input id="r-c" name="est_cost" inputMode="decimal" defaultValue={r ? centsToInput(r.est_cost_cents) : ""} className="num" /></Field>
      </div>
      <Field label="Zutaten" htmlFor="r-i" hint="Eine Zutat pro Zeile, z. B. „500 g Hackfleisch“ oder „2 Zwiebeln“">
        <Textarea id="r-i" name="ingredients" rows={6} defaultValue={r?.ingredients.map((i) => `${i.quantity !== null ? formatQty(i.quantity, i.unit) + " " : ""}${i.name}`).join("\n")} />
      </Field>
      <Field label="Zubereitung" htmlFor="r-z"><Textarea id="r-z" name="instructions" rows={6} defaultValue={r?.instructions ?? ""} /></Field>
      <Field label="Tags" htmlFor="r-g" hint="Kommagetrennt, z. B. vegetarisch, schnell"><Input id="r-g" name="tags" defaultValue={r?.tags.join(", ") ?? ""} /></Field>
      {!r && <VisibilityField scope={scope} />}
      <SubmitButton className="w-full">Speichern</SubmitButton>
    </>
  );
}

export function RecipeList({ recipes, scope, canWrite }: { recipes: Recipe[]; scope: "me" | "family"; canWrite: boolean }) {
  const sp = useSearchParams();
  const [q, setQ] = useState("");
  const [view, setView] = useState<Recipe | null>(() => recipes.find((r) => r.id === sp.get("id")) ?? null);
  const [edit, setEdit] = useState<Recipe | null>(null);
  const [pending, run] = useRun();
  const del = useDelete();
  const list = recipes.filter((r) => !q || `${r.title} ${r.tags.join(" ")} ${r.ingredients.map((i) => i.name).join(" ")}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Rezepte durchsuchen" placeholder="Rezept, Zutat oder Tag suchen" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-sm flex-1" />
        {canWrite && (
          <FormDialog title="Neues Rezept" action={saveRecipe} openParam="rezept" wide trigger={<Button className="ml-auto"><Plus /> Rezept</Button>}>
            {(s) => <RecipeFields s={s} scope={scope} />}
          </FormDialog>
        )}
      </div>
      {!list.length ? (
        <Card><EmptyState icon={UtensilsCrossed} title={q ? "Nichts gefunden" : "Noch keine Rezepte"} text={q ? undefined : "Lieblingsgerichte sammeln, Portionen umrechnen, Zutaten automatisch einkaufen."} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((r) => (
            <Card key={r.id} className="flex items-start gap-3 p-4">
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setView(r)}>
                <p className="truncate font-medium">{r.title}</p>
                <p className="mt-0.5 text-[12px] text-muted num">{r.servings} Portionen{r.prep_minutes ? ` · ${r.prep_minutes} Min.` : ""} · {r.ingredients.length} Zutaten{r.est_cost_cents ? ` · ≈ ${formatCents(r.est_cost_cents)}` : ""}</p>
                {r.tags.length > 0 && <p className="mt-1 flex flex-wrap gap-1">{r.tags.map((t) => <Badge key={t}>#{t}</Badge>)}</p>}
              </button>
              {canWrite && <Button size="iconSm" variant="ghost" disabled={pending} aria-pressed={r.is_favorite} aria-label={r.is_favorite ? `${r.title} aus Favoriten entfernen` : `${r.title} als Favorit markieren`} onClick={() => run(toggleRecipeFavorite(r.id, !r.is_favorite))}>
                <Heart className={cn(r.is_favorite && "fill-danger text-danger")} />
              </Button>}
              {canWrite && <RowMenu label={`Aktionen für ${r.title}`} items={[
                { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(r) },
                { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(`Rezept „${r.title}“ löschen? Geplante Mahlzeiten bleiben ohne Rezept erhalten.`, () => deleteRecipe(r.id)) },
              ]} />}
            </Card>
          ))}
        </div>
      )}
      {view && <RecipeView r={view} onClose={() => setView(null)} />}
      {edit && <ControlledFormDialog title="Rezept bearbeiten" action={saveRecipe} onClose={() => setEdit(null)} wide>{(s) => <RecipeFields r={edit} s={s} scope={scope} />}</ControlledFormDialog>}
    </div>
  );
}
