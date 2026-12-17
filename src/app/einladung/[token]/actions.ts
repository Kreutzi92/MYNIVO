"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/server/context";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/lib/server/actions";
import { cookies } from "next/headers";
import { INVITE_COOKIE } from "@/lib/invite-memory";

/** Gemerkten Einladungslink vergessen (Cookie + Konto). */
async function forgetInvite(supabase: Awaited<ReturnType<typeof createClient>>) {
  (await cookies()).delete(INVITE_COOKIE);
  await supabase.auth.updateUser({ data: { invite_token: null } });
}

/** „Nein danke“: eigenen Haushalt gründen statt beizutreten. */
export async function declineInvite(): Promise<void> {
  await requireUser();
  await forgetInvite(await createClient());
  redirect("/onboarding");
}

export async function acceptInviteToken(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const token = z.string().min(20).max(200).safeParse(fd.get("token"));
  if (!token.success) return { ok: false, error: "Ungültiger Einladungslink." };
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token.data });
  if (error) return { ok: false, error: error.message.includes("Versuche") ? error.message : "Die Einladung ist ungültig oder abgelaufen." };
  const { data: s } = await supabase.from("user_settings").select("onboarding_step, onboarding_completed_at").eq("user_id", user.id).single();
  // Neu registriert: Haushaltswahl im Onboarding überspringen – der Haushalt steht ja schon fest.
  const fresh = !s?.onboarding_completed_at;
  await supabase.from("user_settings").update({
    active_household_id: data,
    ...(fresh ? { onboarding_step: Math.max(s?.onboarding_step ?? 1, 5) } : {}),
  }).eq("user_id", user.id);
  await forgetInvite(supabase);
  revalidatePath("/", "layout");
  redirect(fresh ? "/onboarding" : "/uebersicht");
}
