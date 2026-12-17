"use server";
import { revalidatePath } from "next/cache";
import { getAppContext } from "@/lib/server/context";
import { dbError, type ActionResult } from "@/lib/server/actions";
import { zUuid } from "@/lib/validation";

export async function markRead(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", zUuid.parse(id)).is("read_at", null);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function markAllRead(): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("mark_all_notifications_read");
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Alles als gelesen markiert." };
}

export async function deleteNotification(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("notifications").delete().eq("id", zUuid.parse(id));
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function deleteRead(): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("notifications").delete().eq("user_id", ctx.user.id).not("read_at", "is", null);
  if (error) return dbError(error);
  revalidatePath("/", "layout");
  return { ok: true, message: "Gelesene Benachrichtigungen gelöscht." };
}
