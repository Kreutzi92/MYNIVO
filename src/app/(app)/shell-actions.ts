"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export async function setScope(scope: "me" | "family") {
  const jar = await cookies();
  jar.set("mynivo-scope", scope === "family" ? "family" : "me", {
    path: "/", sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production", maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath("/", "layout");
}

export async function setActiveHousehold(householdId: string) {
  const id = z.string().uuid().parse(householdId);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  // RLS + Policy-Check (is_member) verhindern fremde Haushalte
  await supabase.from("user_settings").update({ active_household_id: id }).eq("user_id", user.id);
  revalidatePath("/", "layout");
}

export async function markNotificationsRead() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/", "layout");
}

export async function saveTheme(theme: "system" | "light" | "dark") {
  const t = z.enum(["system", "light", "dark"]).parse(theme);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("user_settings").update({ theme: t }).eq("user_id", user.id);
}
