import { getAppContext } from "@/lib/server/context";
import { SecuritySettings } from "./client";

export const metadata = { title: "Sicherheit" };

export default async function SecurityPage() {
  const ctx = await getAppContext();
  const [{ data: sessions }, { data: factors }, { data: claims }] = await Promise.all([
    ctx.supabase.rpc("my_sessions"),
    ctx.supabase.auth.mfa.listFactors(),
    ctx.supabase.auth.getClaims(),
  ]);
  const currentSession = (claims?.claims as { session_id?: string } | undefined)?.session_id ?? null;
  const providers = (ctx.user.app_metadata?.providers as string[] | undefined) ?? ["email"];
  return (
    <SecuritySettings
      email={ctx.user.email ?? ""}
      hasPassword={providers.includes("email")}
      totp={(factors?.totp ?? []).map((f) => ({ id: f.id, name: f.friendly_name ?? "Authenticator", status: f.status, created_at: f.created_at }))}
      sessions={(sessions ?? []).map((s) => ({ ...s, current: s.id === currentSession }))}
    />
  );
}
