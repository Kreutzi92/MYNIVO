"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDate, zDateOptional, zMoneyOptional, zUuid } from "@/lib/validation";

const done = (message?: string): ActionResult => { revalidatePath("/familie", "layout"); revalidatePath("/uebersicht"); return { ok: true, message }; };

async function familyCtx() {
  const ctx = await getAppContext();
  if (!ctx.householdId) return { ctx, error: { ok: false, error: "Lege zuerst einen Haushalt an." } as ActionResult };
  if (ctx.level < 3) return { ctx, error: { ok: false, error: "Nur Erwachsene können Kinderprofile verwalten." } as ActionResult };
  return { ctx, error: null };
}

// ---------------------------------------------------------------------------
// Kinderprofile
// ---------------------------------------------------------------------------
const childSchema = z.object({
  id: zUuid.optional(),
  first_name: z.string().trim().min(1, "Vorname fehlt.").max(60),
  birthday: zDateOptional,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#F59E0B"),
  institution_type: z.enum(["none", "daycare", "kindergarten", "school"]).default("none"),
  institution_name: z.string().trim().max(120).optional(),
  class_name: z.string().trim().max(40).optional(),
  allowance: zMoneyOptional,
  allowance_interval: z.enum(["weekly", "monthly", ""]).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function saveChild(_: ActionResult | null, fd: FormData): Promise<ActionResult<{ id: string }>> {
  const p = parseForm(childSchema, formToObject(fd));
  if (!p.ok) return p;
  const { ctx, error } = await familyCtx();
  if (error) return error as ActionResult<never>;
  const { id, allowance, allowance_interval, institution_name, class_name, notes, ...rest } = p.data;
  if (rest.birthday && rest.birthday > new Date().toISOString().slice(0, 10)) return { ok: false, error: "Geburtstag liegt in der Zukunft.", fieldErrors: { birthday: ["Geburtstag liegt in der Zukunft."] } };
  const row = {
    ...rest, institution_name: institution_name || null, class_name: class_name || null, notes: notes || null,
    allowance_cents: allowance ?? null, allowance_interval: allowance ? (allowance_interval || "monthly") : null,
  };
  if (id) {
    const { error: e } = await ctx.supabase.from("children").update(row).eq("id", id);
    if (e) return dbError(e);
    done("Profil gespeichert.");
    return { ok: true, message: "Profil gespeichert.", data: { id } };
  }
  const { data, error: e } = await ctx.supabase.from("children").insert({ ...row, household_id: ctx.householdId!, created_by: ctx.user.id }).select("id").single();
  if (e) return dbError(e);
  done();
  return { ok: true, message: `${row.first_name} wurde hinzugefügt.`, data: { id: data.id } };
}

export async function deleteChild(id: string): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("children").delete().eq("id", zUuid.parse(id));
  return e ? dbError(e) : done("Profil gelöscht.");
}

// Stundenplan
export async function addTimetable(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    child_id: zUuid, weekday: z.coerce.number().int().min(1).max(7),
    starts: z.string().regex(/^\d{2}:\d{2}$/, "Uhrzeit fehlt."), ends: z.string().regex(/^\d{2}:\d{2}$/, "Uhrzeit fehlt."),
    subject: z.string().trim().min(1, "Fach fehlt.").max(80), room: z.string().trim().max(40).optional(),
  }).refine((d) => d.ends > d.starts, { path: ["ends"], message: "Ende muss nach dem Beginn liegen." }), formToObject(fd));
  if (!p.ok) return p;
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_timetable").insert({ ...p.data, room: p.data.room || null });
  return e ? dbError(e) : done("Eintrag hinzugefügt.");
}
export async function deleteTimetable(id: string): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_timetable").delete().eq("id", zUuid.parse(id));
  return e ? dbError(e) : done();
}

// Wunschliste
export async function addWish(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    child_id: zUuid, title: z.string().trim().min(1, "Was wünscht sich das Kind?").max(160), price: zMoneyOptional,
    link: z.string().trim().max(500).optional().refine((v) => !v || /^https:\/\//.test(v), "Link muss mit https:// beginnen."),
    occasion: z.string().trim().max(60).optional(),
  }), formToObject(fd));
  if (!p.ok) return p;
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_wishlist").insert({
    child_id: p.data.child_id, title: p.data.title, price_cents: p.data.price ?? null, link: p.data.link || null, occasion: p.data.occasion || null,
  });
  return e ? dbError(e) : done("Wunsch notiert.");
}
/** Reservieren verhindert Doppelkäufe; nur die reservierende Person kann wieder freigeben. */
export async function reserveWish(id: string, reserve: boolean): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const q = ctx.supabase.from("child_wishlist").update({ reserved_by: reserve ? ctx.user.id : null }).eq("id", zUuid.parse(id));
  const { data, error: e } = await (reserve ? q.is("reserved_by", null) : q.eq("reserved_by", ctx.user.id)).select("id");
  if (e) return dbError(e);
  if (!data?.length) return { ok: false, error: reserve ? "Schon von jemand anderem reserviert." : "Nur wer reserviert hat, kann freigeben." };
  return done(reserve ? "Reserviert – die anderen sehen, dass du dich kümmerst." : "Reservierung aufgehoben.");
}
export async function fulfillWish(id: string, fulfilled: boolean): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_wishlist").update({ fulfilled }).eq("id", zUuid.parse(id));
  return e ? dbError(e) : done(fulfilled ? "Wunsch erfüllt 🎁" : undefined);
}
export async function deleteWish(id: string): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_wishlist").delete().eq("id", zUuid.parse(id));
  return e ? dbError(e) : done();
}

// Taschengeld & Belohnungen (Journal: Ausgaben werden negativ gebucht)
export async function addLedger(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    child_id: zUuid, kind: z.enum(["allowance", "reward", "spend", "savings"]),
    amount: zMoneyOptional, points: z.coerce.number().int().min(-10000).max(10000).optional().or(z.literal("").transform(() => undefined)),
    reason: z.string().trim().max(200).optional(),
  }).superRefine((d, c) => {
    if (!d.amount && !d.points) c.addIssue({ code: "custom", path: ["amount"], message: "Betrag oder Punkte angeben." });
    if (d.amount !== null && d.amount !== undefined && d.amount < 0) c.addIssue({ code: "custom", path: ["amount"], message: "Bitte positiven Betrag eingeben." });
  }), formToObject(fd));
  if (!p.ok) return p;
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const amount = p.data.amount ?? 0;
  const signed = p.data.kind === "spend" || p.data.kind === "savings" ? -amount : amount;
  const { error: e } = await ctx.supabase.from("child_ledger").insert({
    child_id: p.data.child_id, kind: p.data.kind, amount_cents: signed, points: p.data.points ?? 0, reason: p.data.reason || null, created_by: ctx.user.id,
  });
  return e ? dbError(e) : done("Gebucht.");
}
export async function deleteLedger(id: string): Promise<ActionResult> {
  const { ctx, error } = await familyCtx();
  if (error) return error;
  const { error: e } = await ctx.supabase.from("child_ledger").delete().eq("id", zUuid.parse(id));
  return e ? dbError(e) : done("Buchung entfernt.");
}

// ---------------------------------------------------------------------------
// Reisen
// ---------------------------------------------------------------------------
export async function saveTrip(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    id: zUuid.optional(), title: z.string().trim().min(1, "Titel fehlt.").max(120), destination: z.string().trim().max(120).optional(),
    starts_on: zDate, ends_on: zDate, budget: zMoneyOptional, notes: z.string().trim().max(4000).optional(),
    visibility: z.enum(["household", "members", "private"]).optional(),
  }).refine((d) => d.ends_on >= d.starts_on, { path: ["ends_on"], message: "Ende liegt vor dem Beginn." }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, budget, visibility, destination, notes, ...rest } = p.data;
  const row = { ...rest, destination: destination || null, notes: notes || null, budget_cents: budget ?? null };
  const { error } = id
    ? await ctx.supabase.from("trips").update(row).eq("id", id)
    : await ctx.supabase.from("trips").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Reise gespeichert.");
}
export async function deleteTrip(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("trips").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Reise gelöscht.");
}

