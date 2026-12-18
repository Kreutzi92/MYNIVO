import { getAppContext } from "@/lib/server/context";
import { PageHeader } from "@/components/shell/page-header";
import { NotificationList } from "./client";
import { PushHint } from "@/components/push-hint";

export const metadata = { title: "Benachrichtigungen" };

export default async function NotificationsPage() {
  const ctx = await getAppContext();
  await ctx.supabase.rpc("generate_my_reminders");
  const { data } = await ctx.supabase.from("notifications")
    .select("id, type, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false }).limit(200);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Benachrichtigungen" subtitle="Erinnerungen, Fristen und Neuigkeiten aus deinen Haushalten" />
      <PushHint />
      <NotificationList items={data ?? []} />
    </div>
  );
}
