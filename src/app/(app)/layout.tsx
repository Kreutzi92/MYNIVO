import { redirect } from "next/navigation";
import { dataParams, getAppContext } from "@/lib/server/context";
import { AppDataProvider } from "@/components/providers/app-data";
import { visibleNav } from "@/lib/nav";
import { Sidebar } from "@/components/shell/sidebar";
import { BottomNav } from "@/components/shell/bottom-nav";
import { TopBar } from "@/components/shell/top-bar";
import { MotionPrefs } from "@/components/shell/motion-prefs";
import { SwipeNav } from "@/components/shell/swipe-nav";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getAppContext();
  if (!ctx.settings.onboarding_completed_at) redirect("/onboarding");
  const [{ count }, avatar] = await Promise.all([
    ctx.supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null),
    ctx.profile.avatar_path
      ? ctx.supabase.storage.from("avatars").createSignedUrl(ctx.profile.avatar_path, 3600)
      : Promise.resolve({ data: null }),
  ]);
  const nav = visibleNav(ctx.settings.enabled_modules, ctx.settings.nav_order).map((n) => n.key);
  return (
    <AppDataProvider params={dataParams(ctx)}>
    <div className="flex min-h-dvh">
      <MotionPrefs reduced={ctx.settings.reduced_motion} theme={ctx.settings.theme} accent={ctx.settings.accent} />
      <Sidebar items={nav} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          scope={ctx.scope}
          name={ctx.displayName}
          avatarUrl={avatar.data?.signedUrl ?? null}
          color={ctx.profile.color}
          unread={count ?? 0}
          userId={ctx.user.id}
          households={ctx.memberships.map((m) => ({ id: m.household_id, name: m.household.name }))}
          activeHouseholdId={ctx.householdId}
        />
        <main id="inhalt" className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 lg:px-8 lg:pb-12 lg:pt-8">{children}</main>
      </div>
      <BottomNav />
      <SwipeNav />
    </div>
    </AppDataProvider>
  );
}
