import { getAppContext, scopeFilter } from "@/lib/server/context";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { NotesView, type Note } from "./client";

export const metadata = { title: "Notizen" };

export default async function NotesPage() {
  const ctx = await getAppContext();
  const [{ data }, members] = await Promise.all([
    scopeFilter(ctx.supabase.from("notes").select("id, title, body, pinned, color, owner_id, household_id, updated_at"), ctx).order("pinned", { ascending: false }).order("updated_at", { ascending: false }).limit(500),
    ctx.scope === "family" && ctx.householdId ? ctx.supabase.rpc("household_directory", { p_household: ctx.householdId }).then((r) => r.data ?? []) : Promise.resolve([]),
  ]);
  return (
    <div>
      <PageHeader title="Notizen" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      <NotesView notes={(data ?? []) as Note[]} scope={ctx.scope} householdId={ctx.householdId} canWrite={ctx.scope === "me" || ctx.level >= 2}
        names={Object.fromEntries(members.map((m) => [m.user_id, m.display_name ?? "Mitglied"]))} meId={ctx.user.id} />
    </div>
  );
}
