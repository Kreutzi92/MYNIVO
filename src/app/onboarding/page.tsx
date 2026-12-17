import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { INVITE_COOKIE, INVITE_TOKEN_RE } from "@/lib/invite-memory";
import { requireUser } from "@/lib/server/context";
import { createClient } from "@/lib/supabase/server";
import { Wizard } from "./wizard";

export const metadata = { title: "Willkommen" };

export default async function OnboardingPage() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: profile }, { data: settings }, { data: members }] = await Promise.all([
    supabase.from("profiles").select("first_name,last_name,birthday").eq("id", user.id).single(),
    supabase.from("user_settings").select("onboarding_step,onboarding_completed_at,enabled_modules,active_household_id").eq("user_id", user.id).single(),
    supabase.from("household_members").select("household_id").eq("user_id", user.id).eq("status", "active"),
  ]);
  if (settings?.onboarding_completed_at) redirect("/uebersicht");

  // Über einen Einladungslink gekommen (auch wenn die Bestätigungsmail woanders geöffnet wurde)?
  // Dann zuerst die Einladung zeigen – sonst gründet man leicht aus Versehen einen eigenen Haushalt.
  const pending = await pendingInvite(supabase);
  if (pending) {
    const { data: inv } = await supabase.rpc("preview_invitation", { p_token: pending });
    // Gültig? Dann annehmen lassen (bereits Mitglied → Annehmen ist harmlos und löscht den Merker)
    if (inv?.[0]) redirect(`/einladung/${pending}`);
  }
  return (
    <Wizard
      initialStep={Math.min(Math.max(settings?.onboarding_step ?? 1, 1), 8)}
      profile={{ first_name: profile?.first_name ?? "", last_name: profile?.last_name ?? "", birthday: profile?.birthday ?? "" }}
      modules={settings?.enabled_modules ?? []}
      householdId={settings?.active_household_id ?? members?.[0]?.household_id ?? null}
    />
  );
}

async function pendingInvite(supabase: Awaited<ReturnType<typeof createClient>>): Promise<string | null> {
  const fromCookie = (await cookies()).get(INVITE_COOKIE)?.value;
  if (fromCookie && INVITE_TOKEN_RE.test(fromCookie)) return fromCookie;
  const { data } = await supabase.auth.getUser();
  const meta = data.user?.user_metadata?.invite_token;
  return typeof meta === "string" && INVITE_TOKEN_RE.test(meta) ? meta : null;
}
