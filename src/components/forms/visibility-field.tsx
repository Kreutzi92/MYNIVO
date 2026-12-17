import { Field, Select } from "@/components/ui/input";

/** Sichtbarkeit für neue Haushaltsdatensätze (im privaten Bereich immer privat). */
export function VisibilityField({ scope, defaultValue = "household" }: { scope: "me" | "family"; defaultValue?: "household" | "members" }) {
  if (scope !== "family") {
    return <p className="rounded-xl bg-field px-3 py-2 text-[12px] text-muted">Sichtbarkeit: <strong className="text-fg">Privat</strong> – nur für dich.</p>;
  }
  return (
    <Field label="Sichtbarkeit" htmlFor="visibility" hint="„Ausgewählte Mitglieder“: Freigabe anschließend in der Detailansicht festlegen.">
      <Select id="visibility" name="visibility" defaultValue={defaultValue}>
        <option value="household">Gesamter Haushalt</option>
        <option value="members">Ausgewählte Mitglieder</option>
      </Select>
    </Field>
  );
}
