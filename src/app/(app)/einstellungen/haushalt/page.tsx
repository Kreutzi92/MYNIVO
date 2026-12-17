import { getAppContext, ROLE_LABEL } from "@/lib/server/context";
import { HouseholdSettings } from "./client";

export const metadata = { title: "Haushalt" };

export default async function HouseholdSettingsPage() {
  const ctx = await getAppContext();
  const h = ctx.household;
  const [members, { data: invites }] = h
    ? await Promise.all([
      ctx.supabase.rpc("household_directory", { p_household: h.household_id }).then((r) => r.data ?? []),
      ctx.level >= 4
        ? ctx.supabase.from("household_invitations").select("id, code, role, expires_at, max_uses, use_count, revoked_at, email").eq("household_id", h.household_id).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ])
    : [[], { data: [] }];
  return (
    <HouseholdSettings
      meId={ctx.user.id}
      households={ctx.memberships.map((m) => ({ id: m.household_id, name: m.household.name, role: ROLE_LABEL[m.role] }))}
      active={h ? { id: h.household_id, name: h.household.name, type: h.household.type, role: h.role, level: ctx.level } : null}
      members={members.map((m) => ({ id: m.user_id, name: m.display_name ?? "Mitglied", color: m.color, role: m.role, roleLabel: ROLE_LABEL[m.role] }))}
      invites={(invites ?? []).filter((i) => i.use_count < i.max_uses)}
    />
  );
}
