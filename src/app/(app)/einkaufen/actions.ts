"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDateOptional, zMoneyOptional, zOptText, zText, zUuid } from "@/lib/validation";
import { guessCategory, parseItem } from "@/lib/shopping";
import { parseMoney } from "@/lib/money";

const done = (message?: string, data?: unknown): ActionResult => {
  revalidatePath("/einkaufen", "layout");
  revalidatePath("/uebersicht");
  return { ok: true, message, data };
};
const optUuid = zUuid.optional().or(z.literal("").transform(() => undefined));

// ---------------------------------------------------------------------------
// Listen
// ---------------------------------------------------------------------------
const listSchema = z.object({
  id: optUuid,
  name: zText(80, "Name"),
  store: zOptText(80),
  budget: zMoneyOptional,
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveList(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(listSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, budget, visibility, ...rest } = p.data;
  const row = { ...rest, store: rest.store ?? null, budget_cents: budget && budget > 0 ? budget : null };
  if (id) {
    const { error } = await ctx.supabase.from("shopping_lists").update(row).eq("id", id);
    return error ? dbError(error) : done("Liste gespeichert.");
  }
  const { data, error } = await ctx.supabase.from("shopping_lists").insert({ ...row, ...ownership(ctx, visibility) }).select("id").single();
  return error ? dbError(error) : done("Liste angelegt.", { id: data.id });
}

export async function archiveList(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("shopping_lists").update({ archived }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(archived ? "Liste archiviert." : "Liste wiederhergestellt.");
}

export async function deleteList(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("shopping_lists").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Liste gelöscht.");
}

// ---------------------------------------------------------------------------
// Artikel: Schnelleingabe mit Produktgedächtnis (Kategorie, letzter Preis)
// ---------------------------------------------------------------------------
export async function addItems(listId: string, raw: string): Promise<ActionResult<{ count: number }>> {
  const id = zUuid.safeParse(listId);
  if (!id.success) return { ok: false, error: "Ungültige Liste" };
  // Mehrere Artikel durch Komma, Semikolon, Zeilenumbruch oder " und " getrennt
  const parts = raw.slice(0, 4000).split(/\n|,|;|\s+und\s+/i).map((s) => parseItem(s)).filter((x): x is NonNullable<typeof x> => !!x).slice(0, 50);
  if (!parts.length) return { ok: false, error: "Bitte einen Artikel eingeben." };
  const ctx = await getAppContext();
  const { data: list, error } = await ctx.supabase.from("shopping_lists").select("id, household_id").eq("id", id.data).single();
  if (error || !list) return dbError(error);

  const names = new Set(parts.map((p) => p.name.toLowerCase()));
  let pq = ctx.supabase.from("products").select("id, name, category, default_unit, last_price_cents");
  pq = list.household_id ? pq.eq("household_id", list.household_id) : pq.is("household_id", null).eq("owner_id", ctx.user.id);
  const { data: known } = await pq.limit(2000);
  const byName = new Map((known ?? []).filter((k) => names.has(k.name.toLowerCase())).map((k) => [k.name.toLowerCase(), k]));

  const rows = [];
  for (const p of parts) {
    let prod = byName.get(p.name.toLowerCase());
    if (!prod) {
      const { data } = await ctx.supabase.from("products").insert({
        owner_id: ctx.user.id, household_id: list.household_id, visibility: list.household_id ? "household" : "private",
        name: p.name, category: guessCategory(p.name), default_unit: p.unit,
      }).select("id, name, category, default_unit, last_price_cents").single();
      if (data) { prod = data; byName.set(p.name.toLowerCase(), data); }
    }
    rows.push({
      list_id: list.id, added_by: ctx.user.id, product_id: prod?.id ?? null, name: prod?.name ?? p.name, quantity: p.quantity,
      unit: p.unit ?? prod?.default_unit ?? null, category: prod?.category ?? guessCategory(p.name),
      // Letzter Preis gilt je Position; bei Stückzahl ohne Einheit hochrechnen
      est_price_cents: prod?.last_price_cents != null ? Math.round(prod.last_price_cents * (p.unit ? 1 : p.quantity)) : null,
    });
  }
  const { error: e2 } = await ctx.supabase.from("shopping_items").insert(rows);
  if (e2) return dbError(e2);
  revalidatePath("/uebersicht");
  return { ok: true, data: { count: rows.length } };
}

const itemSchema = z.object({
  id: zUuid,
  name: zText(120, "Name"),
  quantity: z.string().trim().transform((v) => Number(v.replace(",", "."))).pipe(z.number().positive("Menge muss größer als 0 sein.").max(9999)),
  unit: zOptText(20),
  category: z.string().max(40),
  note: zOptText(300),
  price: zMoneyOptional,
});

export async function saveItem(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(itemSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, price, ...rest } = p.data;
  const { data: item, error } = await ctx.supabase.from("shopping_items")
    .update({ ...rest, unit: rest.unit ?? null, note: rest.note ?? null, actual_price_cents: price ?? null }).eq("id", id).select("product_id").single();
  if (error) return dbError(error);
  // Abteilung und Einheit fürs nächste Mal merken
  if (item.product_id) await ctx.supabase.from("products").update({ category: rest.category, default_unit: rest.unit ?? null }).eq("id", item.product_id);
  return { ok: true, message: "Gespeichert." };
}

// ---------------------------------------------------------------------------
// Einkauf abschließen – genau eine Buchung (Idempotenzschlüssel + DB-Sperre)
// ---------------------------------------------------------------------------
export async function completeShopping(input: { list_id: string; total: string; account_id?: string; store?: string; key: string; restock: boolean }): Promise<ActionResult> {
  const parsed = z.object({
    list_id: zUuid, total: z.string().max(30), account_id: optUuid, store: z.string().trim().max(80).optional(), key: z.string().min(8).max(90), restock: z.boolean(),
  }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Ungültige Eingabe" };
  const total = parsed.data.total.trim() ? parseMoney(parsed.data.total) : 0;
  if (total == null || total < 0) return { ok: false, error: "Bitte einen gültigen Betrag eingeben." };
  if (total > 0 && !parsed.data.account_id) return { ok: false, error: "Bitte ein Konto wählen – oder „Nicht buchen“." };
  const ctx = await getAppContext();
  const { data: rid, error } = await ctx.supabase.rpc("complete_shopping", {
    p_list: parsed.data.list_id, p_total_cents: total, p_idempotency_key: `shop:${parsed.data.key}`,
    p_account: parsed.data.account_id, p_store: parsed.data.store || undefined,
  });
  if (error) return dbError(error);
  let restocked = 0;
  if (parsed.data.restock && rid) {
    const { data } = await ctx.supabase.rpc("restock_from_receipt", { p_receipt: rid });
    restocked = data ?? 0;
  }
  revalidatePath("/finanzen", "layout");
  return done(`Einkauf abgeschlossen${total && parsed.data.account_id ? " und gebucht" : ""}.${restocked ? ` ${restocked} Vorräte aufgefüllt.` : ""}`);
}

// ---------------------------------------------------------------------------
// Produkte
// ---------------------------------------------------------------------------
export async function toggleFavorite(id: string, fav: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("products").update({ is_favorite: fav }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(fav ? "Als Favorit gemerkt." : "Favorit entfernt.");
}

// ---------------------------------------------------------------------------
// Vorrat
// ---------------------------------------------------------------------------
const qty = z.string().trim().default("0").transform((v) => Number(v.replace(",", ".") || 0)).pipe(z.number().min(0).max(99999));
const invSchema = z.object({
  id: optUuid,
  name: zText(120, "Name"),
  quantity: qty,
  unit: zOptText(20),
  min_quantity: z.string().trim().optional().transform((v) => (v ? Number(v.replace(",", ".")) : null)).pipe(z.number().min(0).max(99999).nullable()),
  best_before: zDateOptional,
  location: zOptText(60),
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveInventory(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(invSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, visibility, ...rest } = p.data;
  const row = { ...rest, best_before: rest.best_before ?? null, unit: rest.unit ?? null, location: rest.location ?? null };
  if (id) {
    const { error } = await ctx.supabase.from("inventory").update(row).eq("id", id);
    return error ? dbError(error) : done("Vorrat gespeichert.");
  }
  const own = ownership(ctx, visibility);
  // Mit Produkt verknüpfen, damit Einkäufe den Vorrat automatisch auffüllen
  let pq = ctx.supabase.from("products").select("id").ilike("name", rest.name.replace(/[%_]/g, ""));
  pq = own.household_id ? pq.eq("household_id", own.household_id) : pq.is("household_id", null).eq("owner_id", ctx.user.id);
  const { data: found } = await pq.limit(1).maybeSingle();
  let productId = found?.id ?? null;
  if (!productId) {
    const { data: np } = await ctx.supabase.from("products").insert({ ...own, name: rest.name, category: guessCategory(rest.name), default_unit: row.unit }).select("id").single();
    productId = np?.id ?? null;
  }
  const { error } = await ctx.supabase.from("inventory").insert({ ...row, ...own, product_id: productId });
  return error ? dbError(error) : done("Zum Vorrat hinzugefügt.");
}

export async function adjustInventory(id: string, delta: number): Promise<ActionResult> {
  const d = z.number().min(-1000).max(1000).safeParse(delta);
  if (!d.success) return { ok: false, error: "Ungültige Menge" };
  const ctx = await getAppContext();
  const { data: row, error } = await ctx.supabase.from("inventory").select("quantity").eq("id", zUuid.parse(id)).single();
  if (error) return dbError(error);
  const { error: e2 } = await ctx.supabase.from("inventory").update({ quantity: Math.max(0, Number(row.quantity) + d.data) }).eq("id", id);
  return e2 ? dbError(e2) : done();
}

export async function deleteInventory(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("inventory").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Gelöscht.");
}

/** Knappe Vorräte auf eine Liste setzen (nur, was dort noch nicht offen steht). */
export async function inventoryToList(listId: string, inventoryIds: string[]): Promise<ActionResult> {
  const ctx = await getAppContext();
  const lid = zUuid.parse(listId);
  const ids = z.array(zUuid).max(100).parse(inventoryIds);
  const { data: inv } = await ctx.supabase.from("inventory").select("name, unit, min_quantity, quantity, product_id").in("id", ids);
  const { data: open } = await ctx.supabase.from("shopping_items").select("name").eq("list_id", lid).eq("checked", false);
  const have = new Set((open ?? []).map((o) => o.name.toLowerCase()));
  const rows = (inv ?? []).filter((i) => !have.has(i.name.toLowerCase())).map((i) => ({
    list_id: lid, added_by: ctx.user.id, product_id: i.product_id, name: i.name, category: guessCategory(i.name), unit: i.unit,
    quantity: Math.max(1, Number(i.min_quantity ?? 1) - Number(i.quantity)),
  }));
  if (!rows.length) return { ok: true, message: "Alles steht bereits auf der Liste." };
  const { error } = await ctx.supabase.from("shopping_items").insert(rows);
  return error ? dbError(error) : done(`${rows.length} Artikel auf die Liste gesetzt.`);
}
