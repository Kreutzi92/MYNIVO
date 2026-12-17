import { getAppContext } from "@/lib/server/context";
import { PrivacySettings } from "./client";

export const metadata = { title: "Daten & Konto" };

export default async function PrivacyPage() {
  const ctx = await getAppContext();
  const owned = ctx.memberships.filter((m) => m.role === "owner");
  return (
    <PrivacySettings
      aiConsent={ctx.settings.ai_consent}
      aiConsentAt={ctx.settings.ai_consent_at}
      ownedHouseholds={owned.map((m) => m.household.name)}
    />
  );
}
