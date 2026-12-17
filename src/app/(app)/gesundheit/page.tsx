import { Lock } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { addDays, todayIn } from "@/lib/dates";
import { zonedToUtc } from "@/lib/tz";
import { PageHeader } from "@/components/shell/page-header";
import { HealthView, type Entry, type Med, type Mood } from "./client";

export const metadata = { title: "Gesundheit" };

/**
 * Gesundheitsdaten sind immer privat: RLS erlaubt nur den Eigentümer.
 * Auch im Bereich „Unsere Familie“ sieht man hier ausschließlich die eigenen Daten.
 */
export default async function HealthPage() {
  const ctx = await getAppContext();
  const sb = ctx.supabase;
  const tz = ctx.settings.timezone;
  const today = todayIn(tz);
  const dayStart = zonedToUtc(today, "00:00", tz).toISOString();

  const [{ data: entries }, { data: moods }, { data: meds }, { data: logs }] = await Promise.all([
    sb.from("health_entries").select("id, metric, value, value2, recorded_on, recorded_at, activity_type, note")
      .eq("owner_id", ctx.user.id).gte("recorded_on", addDays(today, -365)).order("recorded_on", { ascending: false }).order("recorded_at", { ascending: false }).limit(2000),
    sb.from("mood_entries").select("entry_date, mood, sleep_quality, stress, energy, thoughts")
      .eq("owner_id", ctx.user.id).gte("entry_date", addDays(today, -89)).order("entry_date", { ascending: false }),
    sb.from("medications").select("id, name, dosage, times_of_day, active, note").eq("owner_id", ctx.user.id).order("active", { ascending: false }).order("name"),
    sb.from("medication_logs").select("id, medication_id, taken_at").eq("owner_id", ctx.user.id).gte("taken_at", dayStart).order("taken_at"),
  ]);

  return (
    <div>
      <PageHeader title="Gesundheit" subtitle={
        <span className="inline-flex items-center gap-1.5 rounded-full bg-field px-2 py-0.5 text-[12px] font-medium text-muted"><Lock className="size-3" /> Nur für dich sichtbar</span>
      } />
      {ctx.scope === "family" && (
        <p className="mb-4 rounded-2xl bg-info-soft px-4 py-3 text-[13px] text-info">
          Gesundheitsdaten werden nie mit dem Haushalt geteilt. Du siehst hier nur deine eigenen Einträge.
        </p>
      )}
      <HealthView
        today={today}
        tz={tz}
        entries={(entries ?? []).map((e) => ({ ...e, value: e.value === null ? null : Number(e.value), value2: e.value2 === null ? null : Number(e.value2) })) as Entry[]}
        moods={(moods ?? []) as Mood[]}
        meds={(meds ?? []).map((m) => ({ ...m, times_of_day: (m.times_of_day ?? []).map((t: string) => t.slice(0, 5)), taken: (logs ?? []).filter((l) => l.medication_id === m.id) })) as Med[]}
      />
      <p className="mt-8 text-[12px] text-muted">
        MYNIVO ersetzt keine ärztliche Beratung. Auswertungen sind rein beschreibend und keine Diagnose.
      </p>
    </div>
  );
}
