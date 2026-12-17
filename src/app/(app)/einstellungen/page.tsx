import { getAppContext } from "@/lib/server/context";
import { ProfileSettings } from "./client";

export const metadata = { title: "Profil" };

export default async function ProfilePage() {
  const ctx = await getAppContext();
  const avatar = ctx.profile.avatar_path ? await ctx.supabase.storage.from("avatars").createSignedUrl(ctx.profile.avatar_path, 3600) : null;
  return <ProfileSettings profile={ctx.profile} email={ctx.user.email ?? ""} avatarUrl={avatar?.data?.signedUrl ?? null} meId={ctx.user.id} />;
}
