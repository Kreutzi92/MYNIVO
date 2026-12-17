import { Field, Select } from "@/components/ui/input";

/**
 * Sichtbarkeit neuer Einträge. Mit Haushalt: gemeinsam (Standard), ausgewählte Mitglieder
 * oder „Nur für mich“ (privat, 🔒). Ohne Haushalt ist alles privat.
 */
export function VisibilityField({ scope, defaultValue = "household" }: { scope: "me" | "family"; defaultValue?: "household" | "members" | "private" }) {
  if (scope !== "family") {
    return <p className="rounded-xl bg-field px-3 py-2 text-[12px] text-muted">Sichtbarkeit: <strong className="text-fg">Privat</strong> – nur für dich.</p>;
  }
  return (
    <Field label="Wer sieht das?" htmlFor="visibility" hint="„Nur für mich“ bleibt privat und ist mit 🔒 markiert. „Ausgewählte“: Freigabe danach in der Detailansicht.">
      <Select id="visibility" name="visibility" defaultValue={defaultValue}>
        <option value="household">Gemeinsam – ganze Familie</option>
        <option value="members">Ausgewählte Mitglieder</option>
        <option value="private">🔒 Nur für mich</option>
      </Select>
    </Field>
  );
}
