"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, type ActionResult } from "@/lib/server/actions";
import { zUuid } from "@/lib/validation";

const done = (message?: string): ActionResult => { revalidatePath("/notizen"); revalidatePath("/uebersicht"); return { ok: true, message }; };

export async function createNote(input: { title?: string; body?: string; visibility?: "household" | "members" | "private" } = {}): Promise<ActionResult<{ id: string }>> {
  const p = z.object({ title: z.string().max(200).default(""), body: z.string().max(50000).default(""), visibility: z.enum(["household", "members", "private"]).optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Notiz ist zu lang." };
  const ctx = await getAppContext();
  const { data, error } = await ctx.supabase.from("notes").insert({ title: p.data.title, body: p.data.body, ...ownership(ctx, p.data.visibility) }).select("id").single();
  if (error) return dbError(error);
  revalidatePath("/notizen");
  return { ok: true, data: { id: data.id } };
}

/** Autosave: nur geänderte Felder; leere Notizen werden beim Schließen gelöscht (siehe discardIfEmpty). */
export async function updateNote(id: string, patch: { title?: string; body?: string; pinned?: boolean; color?: string | null }): Promise<ActionResult> {
  const p = z.object({
    title: z.string().max(200, "Titel ist zu lang.").optional(), body: z.string().max(50000, "Notiz ist zu lang (max. 50.000 Zeichen).").optional(),
    pinned: z.boolean().optional(), color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable().optional(),
  }).safeParse(patch);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("notes").update(p.data).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

export async function discardIfEmpty(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  await ctx.supabase.from("notes").delete().eq("id", zUuid.parse(id)).eq("title", "").eq("body", "");
  return done();
}

export async function deleteNote(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("notes").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Notiz gelöscht.");
}
