"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Field, Select } from "@/components/ui/input";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { SettingsCard } from "../client";
import { savePreferences } from "../actions";

export const FEDERAL_STATES: Record<string, string> = {
  BW: "Baden-Württemberg", BY: "Bayern", BE: "Berlin", BB: "Brandenburg", HB: "Bremen", HH: "Hamburg", HE: "Hessen",
  MV: "Mecklenburg-Vorpommern", NI: "Niedersachsen", NW: "Nordrhein-Westfalen", RP: "Rheinland-Pfalz", SL: "Saarland",
  SN: "Sachsen", ST: "Sachsen-Anhalt", SH: "Schleswig-Holstein", TH: "Thüringen",
};
const TIMEZONES = ["Europe/Berlin", "Europe/Vienna", "Europe/Zurich", "Europe/London", "Europe/Madrid", "Europe/Istanbul", "America/New_York", "Asia/Dubai", "UTC"];

type Prefs = { theme: string; reduced_motion: boolean; week_start: number; federal_state: string; finance_month_start_day: number; timezone: string };

export function AppearanceSettings({ initial }: { initial: Prefs }) {
  const { setTheme } = useTheme();
  const tzs = TIMEZONES.includes(initial.timezone) ? TIMEZONES : [initial.timezone, ...TIMEZONES];
  return (
    <ActionForm action={savePreferences} resetOnSuccess={false}>
      {(s) => (
        <>
          <SettingsCard title="Erscheinungsbild">
            <fieldset className="grid grid-cols-3 gap-2" aria-label="Farbschema">
              {([["system", "System", Monitor], ["light", "Hell", Sun], ["dark", "Dunkel", Moon]] as const).map(([v, l, I]) => (
                <label key={v} className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-line p-3 text-sm has-[:checked]:bg-field has-[:checked]:ring-2 has-[:checked]:ring-primary">
                  <input type="radio" name="theme" value={v} defaultChecked={initial.theme === v} className="sr-only" onChange={() => setTheme(v)} />
                  <I className="size-5" /> {l}
                </label>
              ))}
            </fieldset>
            <label className="mt-4 flex items-start gap-3 text-sm">
              <input type="checkbox" name="reduced_motion" defaultChecked={initial.reduced_motion} className="mt-0.5 size-4 accent-[var(--primary)]" />
              <span><span className="font-medium">Bewegungen reduzieren</span><br /><span className="text-muted">Animationen werden auf ein Minimum reduziert.</span></span>
            </label>
          </SettingsCard>

          <SettingsCard title="Region & Kalender">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Bundesland (für Feiertage)" htmlFor="fs" error={fieldError(s, "federal_state")}>
                <Select id="fs" name="federal_state" defaultValue={initial.federal_state}>
                  {Object.entries(FEDERAL_STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </Select>
              </Field>
              <Field label="Zeitzone" htmlFor="tz" error={fieldError(s, "timezone")}>
                <Select id="tz" name="timezone" defaultValue={initial.timezone}>
                  {tzs.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
                </Select>
              </Field>
              <Field label="Woche beginnt am" htmlFor="ws">
                <Select id="ws" name="week_start" defaultValue={String(initial.week_start)}>
                  <option value="1">Montag</option><option value="0">Sonntag</option><option value="6">Samstag</option>
                </Select>
              </Field>
              <Field label="Finanzmonat beginnt am" htmlFor="fm" hint="z. B. 25, wenn dein Gehalt am 25. kommt" error={fieldError(s, "finance_month_start_day")}>
                <Select id="fm" name="finance_month_start_day" defaultValue={String(initial.finance_month_start_day)}>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d}.</option>)}
                </Select>
              </Field>
            </div>
          </SettingsCard>
          <SubmitButton>Speichern</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
