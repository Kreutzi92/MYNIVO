import { getAppContext } from "@/lib/server/context";
import { NotificationSettings } from "./client";

export const metadata = { title: "Benachrichtigungen" };

export default async function NotificationSettingsPage() {
  const { settings, level, household } = await getAppContext();
  const prefs = (settings.notification_prefs ?? {}) as Record<string, boolean>;
  return <NotificationSettings prefs={prefs} adult={!household || level >= 3} />;
}
