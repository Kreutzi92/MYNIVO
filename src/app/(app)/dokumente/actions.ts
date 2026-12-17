"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDateOptional, zUuid } from "@/lib/validation";
import { DOC_CATEGORIES, DOC_MIME, DOC_MAX_BYTES } from "@/lib/documents";

const done = (message?: string): ActionResult => { revalidatePath("/dokumente"); revalidatePath("/uebersicht"); return { ok: true, message }; };

const meta = {
  title: z.string().trim().min(1, "Titel fehlt.").max(160),
  category: z.enum(DOC_CATEGORIES),
  folder: z.string().trim().max(80).optional(),
  tags: z.string().trim().max(300).optional(),
  expires_on: zDateOptional,
  cancel_by: zDateOptional,
  note: z.string().trim().max(2000).optional(),
};
const tagsOf = (s?: string) => [...new Set((s ?? "").split(/[,#]/).map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12);

/**
 * Datensatz zu einer bereits hochgeladenen Datei anlegen. Pfad, Größe und Typ werden
 * am Storage-Objekt geprüft – Angaben des Browsers werden nicht übernommen.
 */
export async function createDocument(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ ...meta, storage_path: z.string(), visibility: z.enum(["household", "members", "private"]).optional() }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const m = p.data.storage_path.match(/^([0-9a-f-]{36})\/([0-9a-f-]{36}\.(pdf|png|jpg|jpeg|webp|heic))$/);
  if (!m || m[1] !== ctx.user.id) return { ok: false, error: "Ungültiger Dateipfad." };
  const { data: objs, error: le } = await ctx.supabase.storage.from("documents").list(ctx.user.id, { search: m[2], limit: 1 });
  const obj = objs?.find((o) => o.name === m[2]);
  if (le || !obj) return { ok: false, error: "Datei wurde nicht gefunden. Bitte erneut hochladen." };
  const size = Number(obj.metadata?.size ?? 0);
  const mime = String(obj.metadata?.mimetype ?? "");
  if (!DOC_MIME.includes(mime as (typeof DOC_MIME)[number]) || size < 1 || size > DOC_MAX_BYTES) {
    await ctx.supabase.storage.from("documents").remove([p.data.storage_path]);
    return { ok: false, error: "Nur PDF, PNG, JPG, WebP oder HEIC bis 25 MB." };
  }
  const { visibility, tags, folder, note, ...rest } = p.data;
  const { error } = await ctx.supabase.from("documents").insert({
    ...rest, folder: folder || null, note: note || null, tags: tagsOf(tags), mime_type: mime, size_bytes: size,
    ...ownership(ctx, visibility),
  });
  if (error) {
    await ctx.supabase.storage.from("documents").remove([p.data.storage_path]);
    return dbError(error);
  }
  return done("Dokument gespeichert.");
}

export async function updateDocument(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({ id: zUuid, ...meta }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, tags, folder, note, ...rest } = p.data;
  const { error } = await ctx.supabase.from("documents").update({ ...rest, folder: folder || null, note: note || null, tags: tagsOf(tags) }).eq("id", id);
  return error ? dbError(error) : done("Gespeichert.");
}

/** Kurzlebiger, signierter Link (60 s) – Dateien sind nie öffentlich. */
export async function documentUrl(id: string, download = false): Promise<ActionResult<{ url: string }>> {
  const ctx = await getAppContext();
  const { data: doc } = await ctx.supabase.from("documents").select("storage_path, title, mime_type").eq("id", zUuid.parse(id)).maybeSingle();
  if (!doc) return { ok: false, error: "Dokument nicht gefunden." };
  const ext = doc.storage_path.split(".").pop();
  const { data, error } = await ctx.supabase.storage.from("documents").createSignedUrl(doc.storage_path, 60, download ? { download: `${doc.title}.${ext}` } : undefined);
  if (error || !data) return { ok: false, error: "Link konnte nicht erstellt werden." };
  return { ok: true, data: { url: data.signedUrl } };
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { data: doc } = await ctx.supabase.from("documents").select("storage_path, owner_id").eq("id", zUuid.parse(id)).maybeSingle();
  if (!doc) return { ok: false, error: "Dokument nicht gefunden." };
  const { error } = await ctx.supabase.from("documents").delete().eq("id", id);
  if (error) return dbError(error);
  // Datei liegt im Ordner der hochladenden Person; nur sie darf löschen (Storage-Policy)
  if (doc.owner_id === ctx.user.id) await ctx.supabase.storage.from("documents").remove([doc.storage_path]);
  return done("Dokument gelöscht.");
}

/** Abgebrochener Upload: Datei wieder entfernen. */
export async function discardUpload(path: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  if (!path.startsWith(`${ctx.user.id}/`)) return { ok: false, error: "Ungültiger Pfad" };
  const { count } = await ctx.supabase.from("documents").select("id", { count: "exact", head: true }).eq("storage_path", path);
  if (!count) await ctx.supabase.storage.from("documents").remove([path]);
  return { ok: true };
}
