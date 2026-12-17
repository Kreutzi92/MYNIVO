import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;

export function assertLocal() {
  const u = new URL(url());
  if (!["127.0.0.1", "localhost"].includes(u.hostname)) {
    throw new Error("Integrationstests laufen ausschließlich gegen den lokalen Supabase-Stack.");
  }
}

export function admin(): SupabaseClient {
  assertLocal();
  return createClient(url(), process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export type TestUser = { id: string; email: string; client: SupabaseClient };

/** Legt einen bestätigten Testnutzer an und meldet ihn an (eigene Session). */
export async function createUser(firstName: string): Promise<TestUser> {
  const email = `test-${firstName.toLowerCase()}-${randomUUID().slice(0, 8)}@mynivo.test`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { first_name: firstName },
  });
  if (error || !data.user) throw error ?? new Error("createUser fehlgeschlagen");
  const client = createClient(url(), process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

export async function deleteUsers(...users: TestUser[]) {
  for (const u of users) await admin().auth.admin.deleteUser(u.id);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function must<T>(res: { data: T; error: unknown }): NonNullable<T> & any {
  if (res.error) throw res.error;
  if (res.data === null || res.data === undefined) throw new Error("Keine Daten");
  return res.data as NonNullable<T>;
}

/** Für RPCs ohne Rückgabewert: nur Fehlerfreiheit prüfen. */
export function ok(res: { error: unknown }) {
  if (res.error) throw res.error;
}
