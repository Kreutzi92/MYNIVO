import { getAppContext } from "@/lib/server/context";
import { AppearanceSettings } from "./client";

export const metadata = { title: "Darstellung & Region" };

export default async function AppearancePage() {
  const { settings: s } = await getAppContext();
  return (
    <AppearanceSettings
      initial={{ theme: s.theme, accent: s.accent, reduced_motion: s.reduced_motion, week_start: s.week_start, federal_state: s.federal_state, finance_month_start_day: s.finance_month_start_day, timezone: s.timezone }}
    />
  );
}
