"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership, type AppContext } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zBool, zDate, zDateOptional, zDecimalOptional, zMoney, zMoneyOptional, zUuid } from "@/lib/validation";

const done = (message?: string): ActionResult => { revalidatePath("/fahrzeuge", "layout"); revalidatePath("/uebersicht"); return { ok: true, message }; };
const km = z.coerce.number({ message: "Kilometerstand fehlt." }).int("Ganze Kilometer").min(0).max(3_000_000);
const kmOpt = z.string().trim().optional().transform((v) => (v ? Number(v.replace(/\./g, "")) : null)).pipe(z.number().int().min(0).max(3_000_000).nullable());

const vehicleSchema = z.object({
  id: zUuid.optional(),
  name: z.string().trim().min(1, "Name fehlt.").max(80),
  make: z.string().trim().max(60).optional(), model: z.string().trim().max(60).optional(),
  plate: z.string().trim().max(20).optional().transform((v) => v?.toUpperCase()),
  fuel_type: z.enum(["petrol", "diesel", "electric", "hybrid", "plugin_hybrid", "lpg", "cng"]),
  initial_odometer_km: kmOpt,
  insurance: zMoneyOptional, tax: zMoneyOptional,
  hu_due: zDateOptional, service_due: zDateOptional, service_due_km: kmOpt,
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveVehicle(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(vehicleSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, insurance, tax, visibility, make, model, plate, initial_odometer_km, ...rest } = p.data;
  const row = { ...rest, make: make || null, model: model || null, plate: plate || null, initial_odometer_km: initial_odometer_km ?? 0, 
    // Versicherung/Steuer laufen jetzt als verknüpfte Verträge; Altwerte nur ändern, wenn das Formular sie schickt
    ...(fd.has("insurance") ? { insurance_yearly_cents: insurance ?? null } : {}), ...(fd.has("tax") ? { tax_yearly_cents: tax ?? null } : {}) };
  const { error } = id
    ? await ctx.supabase.from("vehicles").update(row).eq("id", id)
    : await ctx.supabase.from("vehicles").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Fahrzeug gespeichert.");
}

export async function archiveVehicle(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("vehicles").update({ archived }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(archived ? "Fahrzeug archiviert." : "Fahrzeug reaktiviert.");
}
export async function deleteVehicle(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("vehicles").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Fahrzeug gelöscht.");
}

/** Optional als Ausgabe in den Finanzen buchen – genau einmal (Idempotenz-Schlüssel). */
async function bookExpense(ctx: AppContext, o: { account_id?: string | null; amount: number; date: string; description: string; key: string }) {
  if (!o.account_id || o.amount <= 0) return { id: null as string | null, error: null };
  const { data: cat } = await ctx.supabase.from("transaction_categories").select("id").eq("slug", "mobility").eq("is_system", true).maybeSingle();
  const { data, error } = await ctx.supabase.from("transactions").upsert({
    owner_id: ctx.user.id, account_id: o.account_id, kind: "expense", amount_cents: -o.amount, booked_on: o.date,
    description: o.description, category_id: cat?.id ?? null, source: "vehicle", idempotency_key: o.key,
  }, { onConflict: "owner_id,idempotency_key" }).select("id").single();
  return { id: data?.id ?? null, error };
}

export async function addFuel(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    vehicle_id: zUuid, filled_on: zDate, odometer_km: km, liters: zDecimalOptional, kwh: zDecimalOptional, total: zMoney,
    full_tank: zBool, account_id: z.string().optional(), key: z.string().min(8).max(100),
  }).superRefine((d, c) => {
    if (!d.liters && !d.kwh) c.addIssue({ code: "custom", path: ["liters"], message: "Menge fehlt." });
    if ((d.liters ?? 1) <= 0 || (d.kwh ?? 1) <= 0) c.addIssue({ code: "custom", path: ["liters"], message: "Menge muss größer als 0 sein." });
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const d = p.data;
  const { data: last } = await ctx.supabase.from("fuel_entries").select("odometer_km, filled_on").eq("vehicle_id", d.vehicle_id).lte("filled_on", d.filled_on).order("odometer_km", { ascending: false }).limit(1).maybeSingle();
  if (last && d.odometer_km < last.odometer_km) {
    return { ok: false, error: `Kilometerstand ist kleiner als bei der letzten Tankung (${last.odometer_km.toLocaleString("de-DE")} km).`, fieldErrors: { odometer_km: ["Kleiner als zuletzt."] } };
  }
  const { data: v } = await ctx.supabase.from("vehicles").select("name").eq("id", d.vehicle_id).single();
  const tx = await bookExpense(ctx, { account_id: d.account_id || null, amount: d.total, date: d.filled_on, description: `Tanken · ${v?.name ?? "Fahrzeug"}`, key: `fuel:${d.key}` });
  if (tx.error) return dbError(tx.error);
  const { error } = await ctx.supabase.from("fuel_entries").insert({
    vehicle_id: d.vehicle_id, owner_id: ctx.user.id, filled_on: d.filled_on, odometer_km: d.odometer_km,
    liters: d.liters, kwh: d.kwh, total_cents: d.total, full_tank: !!d.full_tank, transaction_id: tx.id,
  });
  if (error) return dbError(error);
  if (tx.id) revalidatePath("/finanzen", "layout");
  return done(tx.id ? "Tankung gespeichert und als Ausgabe gebucht." : "Tankung gespeichert.");
}

export async function addMaintenance(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    vehicle_id: zUuid, done_on: zDate, kind: z.enum(["inspection", "hu", "repair", "tires", "oil", "other"]),
    odometer_km: kmOpt, cost: zMoneyOptional, note: z.string().trim().max(1000).optional(), next_due: zDateOptional,
    account_id: z.string().optional(), key: z.string().min(8).max(100),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const d = p.data;
  const { data: v } = await ctx.supabase.from("vehicles").select("name").eq("id", d.vehicle_id).single();
  const tx = await bookExpense(ctx, { account_id: d.account_id || null, amount: d.cost ?? 0, date: d.done_on, description: `Werkstatt · ${v?.name ?? "Fahrzeug"}`, key: `maint:${d.key}` });
  if (tx.error) return dbError(tx.error);
  const { error } = await ctx.supabase.from("maintenance_entries").insert({
    vehicle_id: d.vehicle_id, owner_id: ctx.user.id, done_on: d.done_on, kind: d.kind, odometer_km: d.odometer_km,
    cost_cents: d.cost ?? 0, note: d.note || null, next_due: d.next_due, transaction_id: tx.id,
  });
  if (error) return dbError(error);
  // Fälligkeiten am Fahrzeug fortschreiben
  if (d.next_due && (d.kind === "hu" || d.kind === "inspection" || d.kind === "oil")) {
    await ctx.supabase.from("vehicles").update(d.kind === "hu" ? { hu_due: d.next_due } : { service_due: d.next_due }).eq("id", d.vehicle_id);
  }
  if (tx.id) revalidatePath("/finanzen", "layout");
  return done("Eintrag gespeichert.");
}

/** Löscht den Eintrag; eine verknüpfte Finanzbuchung bleibt bewusst erhalten (Kontostand ändert sich nicht still). */
export async function deleteFuel(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("fuel_entries").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Tankung gelöscht. Eine verknüpfte Buchung bleibt in den Finanzen.");
}
export async function deleteMaintenance(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("maintenance_entries").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Eintrag gelöscht. Eine verknüpfte Buchung bleibt in den Finanzen.");
}
