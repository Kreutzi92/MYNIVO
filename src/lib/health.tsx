import type { SVGProps } from "react";

/** Eigene, ruhige Stimmungs-Gesichter (keine Emojis). */
function face(mouth: string, brows?: string) {
  return function Face(props: SVGProps<SVGSVGElement>) {
    return (
      <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" {...props}>
        <circle cx="16" cy="16" r="13" fill="currentColor" fillOpacity=".12" />
        <circle cx="11.5" cy="13.5" r="1.4" fill="currentColor" stroke="none" />
        <circle cx="20.5" cy="13.5" r="1.4" fill="currentColor" stroke="none" />
        {brows && <path d={brows} />}
        <path d={mouth} />
      </svg>
    );
  };
}

export const MOODS = [
  { value: 1, label: "Sehr schlecht", short: "Mies", color: "#EF4444", Face: face("M10.5 22c2.8-3 8.2-3 11 0", "M9 10l4 1.5M23 10l-4 1.5") },
  { value: 2, label: "Eher schlecht", short: "Naja", color: "#F59E0B", Face: face("M11 21.5c2.5-1.6 7.5-1.6 10 0") },
  { value: 3, label: "Okay", short: "Okay", color: "#70757D", Face: face("M11 20.5h10") },
  { value: 4, label: "Gut", short: "Gut", color: "#3B82F6", Face: face("M11 19.5c2.5 2 7.5 2 10 0") },
  { value: 5, label: "Sehr gut", short: "Super", color: "#10B981", Face: face("M10 18.5c3 4 9 4 12 0") },
] as const;

export const SCALE_LABELS: Record<"stress" | "energy" | "sleep_quality", string[]> = {
  stress: ["sehr niedrig", "niedrig", "mittel", "hoch", "sehr hoch"],
  energy: ["sehr wenig", "wenig", "mittel", "viel", "sehr viel"],
  sleep_quality: ["sehr schlecht", "schlecht", "okay", "gut", "sehr gut"],
};

export function bmi(weightKg: number, heightCm: number) {
  if (!weightKg || !heightCm) return null;
  return Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10;
}
/** Nur deskriptive WHO-Einordnung, keine Diagnose. */
export function bmiCategory(b: number) {
  if (b < 18.5) return "Untergewicht (WHO-Kategorie)";
  if (b < 25) return "Normalgewicht (WHO-Kategorie)";
  if (b < 30) return "Übergewicht (WHO-Kategorie)";
  return "Adipositas (WHO-Kategorie)";
}

export type HealthMetric =
  | "height_cm" | "weight_kg" | "body_fat_pct" | "blood_pressure" | "resting_hr" | "steps" | "sleep_hours"
  | "sleep_quality" | "water_ml" | "stress" | "energy" | "activity_min" | "symptom" | "sick_day";

export const METRIC_META: Record<HealthMetric, { label: string; unit: string; step?: string; placeholder?: string; decimals: number }> = {
  weight_kg: { label: "Gewicht", unit: "kg", step: "0.1", placeholder: "72,5", decimals: 1 },
  height_cm: { label: "Größe", unit: "cm", placeholder: "175", decimals: 0 },
  body_fat_pct: { label: "Körperfett", unit: "%", step: "0.1", placeholder: "22", decimals: 1 },
  blood_pressure: { label: "Blutdruck", unit: "mmHg", placeholder: "120", decimals: 0 },
  resting_hr: { label: "Ruhepuls", unit: "bpm", placeholder: "62", decimals: 0 },
  steps: { label: "Schritte", unit: "", placeholder: "8000", decimals: 0 },
  sleep_hours: { label: "Schlaf", unit: "h", step: "0.25", placeholder: "7,5", decimals: 1 },
  sleep_quality: { label: "Schlafqualität", unit: "/5", placeholder: "4", decimals: 0 },
  water_ml: { label: "Wasser", unit: "ml", placeholder: "2000", decimals: 0 },
  stress: { label: "Stress", unit: "/5", placeholder: "3", decimals: 0 },
  energy: { label: "Energie", unit: "/5", placeholder: "3", decimals: 0 },
  activity_min: { label: "Bewegung", unit: "min", placeholder: "30", decimals: 0 },
  symptom: { label: "Beschwerde", unit: "", decimals: 0 },
  sick_day: { label: "Krankheitstag", unit: "", decimals: 0 },
};

/** Reihenfolge im Formular. */
export const METRIC_ORDER: HealthMetric[] = [
  "weight_kg", "sleep_hours", "steps", "activity_min", "water_ml", "blood_pressure", "resting_hr",
  "body_fat_pct", "height_cm", "symptom", "sick_day",
];

export function formatMetric(metric: HealthMetric, value: number | null, value2?: number | null) {
  const m = METRIC_META[metric];
  if (metric === "sick_day") return "krank";
  if (value === null || value === undefined) return "–";
  const n = (v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: m.decimals });
  if (metric === "blood_pressure") return `${n(value)}/${n(value2 ?? 0)} ${m.unit}`;
  return `${n(value)}${m.unit ? (m.unit.startsWith("/") ? m.unit : ` ${m.unit}`) : ""}`;
}

/** Durchschnitt der letzten n Tage (nur Tage mit Wert). */
export function average(values: (number | null | undefined)[]) {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}
