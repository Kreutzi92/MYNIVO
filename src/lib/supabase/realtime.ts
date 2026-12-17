"use client";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

/**
 * Abonniert einen Kanal erst, nachdem das Access-Token der Sitzung an
 * Realtime übergeben wurde. Ohne Token läuft der Beitritt als „anon“ –
 * RLS filtert dann jedes postgres_changes-Event stillschweigend heraus.
 * Gibt eine Aufräumfunktion zurück.
 */
export function subscribeAuthed(
  sb: SupabaseClient,
  build: () => RealtimeChannel,
  onStatus?: (status: string, channel: RealtimeChannel) => void,
) {
  let channel: RealtimeChannel | null = null;
  let cancelled = false;
  void (async () => {
    const { data } = await sb.auth.getSession();
    if (cancelled) return;
    if (data.session?.access_token) await sb.realtime.setAuth(data.session.access_token);
    if (cancelled) return;
    channel = build();
    channel.subscribe((status) => onStatus?.(status, channel!));
  })();
  return () => {
    cancelled = true;
    if (channel) void sb.removeChannel(channel);
  };
}
