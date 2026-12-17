import { NextResponse, type NextRequest } from "next/server";
import { getAppContext } from "@/lib/server/context";
import { toIcs } from "@/lib/calendar/ics";
import { zonedParts } from "@/lib/tz";

/** ICS-Export eines Kalenders (nur, was der Nutzer per RLS lesen darf). */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("kalender") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Ungültiger Kalender" }, { status: 400 });
  const ctx = await getAppContext();
  const { data: cal } = await ctx.supabase.from("calendars").select("id, name").eq("id", id).maybeSingle();
  if (!cal) return NextResponse.json({ error: "Nicht gefunden" }, { status: 404 });
  const { data: events } = await ctx.supabase.from("events").select("id, ics_uid, title, description, location, starts_at, ends_at, all_day, rrule").eq("calendar_id", id).limit(5000);
  const tz = ctx.settings.timezone;
  // Ganztägig: lokale Kalendertage (Ende inklusiv) – die ICS-Bibliothek erwartet Datumswerte
  const day = (iso: string) => `${zonedParts(iso, tz).date}T00:00:00.000Z`;
  const ics = toIcs((events ?? []).map((e) => ({
    uid: e.ics_uid ?? `${e.id}@mynivo`, title: e.title, description: e.description, location: e.location,
    starts_at: e.all_day ? day(e.starts_at) : e.starts_at,
    ends_at: e.all_day ? day(new Date(new Date(e.ends_at).getTime() - 1).toISOString()) : e.ends_at,
    all_day: e.all_day, rrule: e.rrule,
  })), cal.name);
  const name = cal.name.replace(/[^\p{L}\p{N}_-]+/gu, "_").slice(0, 60) || "kalender";
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(name)}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
