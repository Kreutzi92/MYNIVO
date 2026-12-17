import { getAppContext } from "@/lib/server/context";
import { ModuleSettings } from "./client";

export const metadata = { title: "Module" };

export default async function ModulesPage() {
  const { settings } = await getAppContext();
  return <ModuleSettings enabled={settings.enabled_modules} order={settings.nav_order} />;
}
