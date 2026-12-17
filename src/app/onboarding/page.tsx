import { redirect } from "next/navigation";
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
  return (
    <Wizard
      initialStep={Math.min(Math.max(settings?.onboarding_step ?? 1, 1), 8)}
      profile={{ first_name: profile?.first_name ?? "", last_name: profile?.last_name ?? "", birthday: profile?.birthday ?? "" }}
      modules={settings?.enabled_modules ?? []}
      householdId={settings?.active_household_id ?? members?.[0]?.household_id ?? null}
    />
  );
}
