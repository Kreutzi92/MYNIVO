"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/context";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/server/actions";

export async function acceptInviteToken(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const token = z.string().min(20).max(200).safeParse(fd.get("token"));
  if (!token.success) return { ok: false, error: "Ungültiger Einladungslink." };
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token.data });
  if (error) return { ok: false, error: error.message.includes("Versuche") ? error.message : "Die Einladung ist ungültig oder abgelaufen." };
  await supabase.from("user_settings").update({ active_household_id: data }).eq("user_id", user.id);
  revalidatePath("/", "layout");
  redirect("/uebersicht");
}
