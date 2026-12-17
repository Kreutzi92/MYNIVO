"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Heart, Home, KeyRound, User, Users, UsersRound } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/input";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { SignedMoneyInput } from "@/components/forms/signed-money-input";
import { MODULE_LABELS } from "@/lib/nav";
import { WIDGETS, DEFAULT_WIDGETS } from "@/lib/widgets";
import { cn } from "@/lib/utils";
import { completeOnboarding, saveDashboard, saveFirstAccount, saveModules, saveProfile, setupHousehold } from "./actions";

type Mode = "single" | "couple" | "family" | "flatshare" | "join";
const MODES: { value: Mode; label: string; text: string; icon: typeof User }[] = [
  { value: "single", label: "Alleine", text: "Nur dein persönlicher Bereich", icon: User },
  { value: "couple", label: "Als Paar", text: "Gemeinsamer Bereich für zwei", icon: Heart },
  { value: "family", label: "Als Familie", text: "Mit Kindern und Familienkalender", icon: Users },
  { value: "flatshare", label: "Als WG", text: "Einkäufe, Putzplan, Kosten teilen", icon: UsersRound },
  { value: "join", label: "Haushalt beitreten", text: "Mit Einladungscode", icon: KeyRound },
];

export function Wizard({ initialStep, profile, modules, householdId: initialHousehold }: {
  initialStep: number; profile: { first_name: string; last_name: string; birthday: string };
  modules: string[]; householdId: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(initialStep);
  const [mode, setMode] = useState<Mode | null>(null);
  const [householdId, setHouseholdId] = useState(initialHousehold);
  const [mods, setMods] = useState<string[]>(modules);
  const [widgets, setWidgets] = useState<string[]>(DEFAULT_WIDGETS.me);
  const [pending, start] = useTransition();
  const total = 8;

  const next = () => setStep((s) => Math.min(total, s + 1));
  const back = () => setStep((s) => Math.max(1, s - 1));
  const finish = () => start(async () => { await completeOnboarding(); router.replace("/uebersicht"); });

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-8">
      <div className="mb-6 flex items-center justify-between">
        <Logo />
        <span className="text-[13px] text-muted num">Schritt {step} von {total}</span>
      </div>
      <div className="mb-8 flex gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <motion.div key={i} className="h-1 flex-1 rounded-full bg-field" initial={false}
            animate={{ backgroundColor: i < step ? "var(--primary)" : "var(--field)" }} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }} className="flex-1">
          {step === 1 && (
            <div className="pt-10 text-center">
              <h1 className="text-3xl font-semibold tracking-tight">Willkommen bei MYNIVO</h1>
              <p className="mx-auto mt-3 max-w-sm text-[15px] text-muted">
                Finanzen, Termine, Einkäufe, Gesundheit und Familie – an einem ruhigen Ort. Deine Daten bleiben privat, bis du sie bewusst teilst.
              </p>
              <Button size="lg" className="mt-10 w-full max-w-xs" onClick={next}>Los geht’s</Button>
            </div>
          )}

          {step === 2 && (
            <Card className="p-6">
              <h2 className="text-xl font-semibold tracking-tight">Dein Profil</h2>
              <p className="mt-1 text-[14px] text-muted">Nur dein Vorname ist nötig.</p>
              <ActionForm action={saveProfile} className="mt-6 space-y-4" resetOnSuccess={false} onSuccess={next}>
                {(s) => (
                  <>
                    <Field label="Vorname" htmlFor="fn" error={fieldError(s, "first_name")}>
                      <Input id="fn" name="first_name" defaultValue={profile.first_name} autoComplete="given-name" required />
                    </Field>
                    <Field label="Nachname (optional)" htmlFor="ln"><Input id="ln" name="last_name" defaultValue={profile.last_name} autoComplete="family-name" /></Field>
                    <Field label="Geburtstag (optional)" htmlFor="bd"><Input id="bd" name="birthday" type="date" defaultValue={profile.birthday} /></Field>
                    <SubmitButton className="w-full" size="lg">Weiter</SubmitButton>
                  </>
                )}
              </ActionForm>
            </Card>
          )}

          {step === 3 && (
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Wie möchtest du MYNIVO nutzen?</h2>
              <p className="mt-1 text-[14px] text-muted">Du kannst das später jederzeit ändern.</p>
              <div role="radiogroup" aria-label="Nutzungsart" className="mt-6 grid gap-2.5">
                {MODES.map((m) => (
                  <button key={m.value} role="radio" aria-checked={mode === m.value} onClick={() => setMode(m.value)}
                    className={cn("flex items-center gap-4 rounded-2xl border bg-card p-4 text-left transition",
                      mode === m.value ? "border-primary ring-4 ring-primary/10" : "border-line hover:border-line-strong")}>
                    <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><m.icon className="size-5" /></span>
                    <span className="flex-1"><span className="block font-medium">{m.label}</span><span className="text-[13px] text-muted">{m.text}</span></span>
                    {mode === m.value && <Check className="size-5 text-primary" />}
                  </button>
                ))}
              </div>
              <Button size="lg" className="mt-6 w-full" disabled={!mode} onClick={() => (mode === "single" ? setStep(5) : next())}>Weiter</Button>
            </div>
          )}

          {step === 4 && mode && mode !== "single" && (
            <Card className="p-6">
              {mode === "join" ? (
                <>
                  <h2 className="text-xl font-semibold tracking-tight">Einladung annehmen</h2>
                  <p className="mt-1 text-[14px] text-muted">Gib den 8-stelligen Code ein, den du erhalten hast.</p>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-semibold tracking-tight">Euren Haushalt erstellen</h2>
                  <p className="mt-1 text-[14px] text-muted">Mitglieder lädst du im nächsten Schritt oder später in den Einstellungen ein.</p>
                </>
              )}
              <ActionForm action={setupHousehold} className="mt-6 space-y-4" resetOnSuccess={false}
                onSuccess={(s) => { if (s.ok) { setHouseholdId((s.data as { householdId: string | null })?.householdId ?? null); next(); } }}>
                {(s) => (
                  <>
                    <input type="hidden" name="mode" value={mode} />
                    {mode === "join" ? (
                      <Field label="Einladungscode" htmlFor="code" error={fieldError(s, "code")}>
                        <Input id="code" name="code" autoCapitalize="characters" maxLength={8} className="text-center text-lg tracking-[0.3em] uppercase num" required />
                      </Field>
                    ) : (
                      <>
                        <Field label="Name des Haushalts" htmlFor="hn" error={fieldError(s, "name")}>
                          <Input id="hn" name="name" placeholder={mode === "flatshare" ? "WG Lindenstraße" : "Familie Muster"} required />
                        </Field>
                        <Field label="Wie organisiert ihr Geld?" htmlFor="fm" hint="Ein Mitglied kann beitragen, ohne Einkommen oder Kontostand offenzulegen.">
                          <Select id="fm" name="finance_model" defaultValue={mode === "flatshare" ? "split_50_50" : "shared_pool"}>
                            <option value="shared_pool">Gemeinsame Kasse</option>
                            <option value="separate">Getrennte Konten</option>
                            <option value="split_50_50">50/50-Aufteilung</option>
                            <option value="income_based">Einkommensabhängig (nur Prozentsatz)</option>
                            <option value="custom_percent">Individuelle Prozente</option>
                            <option value="fixed_contribution">Feste monatliche Beiträge</option>
                            <option value="per_bill">Zuordnung je Rechnung</option>
                          </Select>
                        </Field>
                      </>
                    )}
                    <SubmitButton className="w-full" size="lg">{mode === "join" ? "Beitreten" : "Haushalt erstellen"}</SubmitButton>
                  </>
                )}
              </ActionForm>
            </Card>
          )}

          {step === 5 && (
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Welche Bereiche brauchst du?</h2>
              <p className="mt-1 text-[14px] text-muted">Weniger ist mehr. Du kannst Module jederzeit aktivieren.</p>
              <div className="mt-6 grid grid-cols-2 gap-2">
                {Object.entries(MODULE_LABELS).map(([k, label]) => {
                  const on = mods.includes(k);
                  return (
                    <button key={k} aria-pressed={on} onClick={() => setMods((m) => (on ? m.filter((x) => x !== k) : [...m, k]))}
                      className={cn("flex items-center justify-between rounded-2xl border bg-card px-4 py-3 text-left text-[14px] font-medium transition",
                        on ? "border-primary text-fg" : "border-line text-muted")}>
                      {label}
                      <span className={cn("grid size-5 place-items-center rounded-full border", on ? "border-primary bg-primary text-white" : "border-line-strong")}>
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>
              <Button size="lg" className="mt-6 w-full" disabled={pending} onClick={() => start(async () => { await saveModules(mods); next(); })}>Weiter</Button>
            </div>
          )}

          {step === 6 && (
            <div>
              <h2 className="text-xl font-semibold tracking-tight">Dein Dashboard</h2>
              <p className="mt-1 text-[14px] text-muted">Wähle, was du auf einen Blick sehen willst. Später kannst du alles verschieben.</p>
              <div className="mt-6 space-y-5">
                {(["Finanzen", "Gesundheit", "Organisation", "Familie"] as const).map((g) => {
                  const list = WIDGETS.filter((w) => w.group === g && w.scopes.includes("me") && mods.includes(w.module));
                  if (!list.length) return null;
                  return (
                    <div key={g}>
                      <p className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">{g}</p>
                      <div className="flex flex-wrap gap-2">
                        {list.map((w) => {
                          const on = widgets.includes(w.type);
                          return (
                            <button key={w.type} aria-pressed={on} onClick={() => setWidgets((x) => (on ? x.filter((t) => t !== w.type) : [...x, w.type]))}
                              className={cn("rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition",
                                on ? "border-primary bg-primary-soft text-primary" : "border-line bg-card text-muted hover:text-fg")}>
                              {w.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <Button size="lg" className="mt-8 w-full" disabled={pending} onClick={() => start(async () => { await saveDashboard(widgets, householdId); next(); })}>Weiter</Button>
            </div>
          )}

          {step === 7 && (
            <Card className="p-6">
              <h2 className="text-xl font-semibold tracking-tight">Erstes Konto (optional)</h2>
              <p className="mt-1 text-[14px] text-muted">Damit MYNIVO dir sofort zeigt, was frei verfügbar ist. Nur für dich sichtbar.</p>
              <ActionForm action={saveFirstAccount} className="mt-6 space-y-4" onSuccess={next}>
                {(s) => (
                  <>
                    <Field label="Kontoname" htmlFor="an" error={fieldError(s, "name")}><Input id="an" name="name" defaultValue="Girokonto" required /></Field>
                    <Field label="Kontoart" htmlFor="at">
                      <Select id="at" name="type" defaultValue="checking">
                        <option value="checking">Girokonto</option><option value="savings">Sparkonto</option><option value="call_money">Tagesgeld</option>
                        <option value="cash">Bargeld</option><option value="credit_card">Kreditkarte</option><option value="paypal">PayPal</option>
                      </Select>
                    </Field>
                    <Field label="Aktueller Kontostand" htmlFor="ab" error={fieldError(s, "balance")} hint="Mit ± umschalten, wenn das Konto im Minus ist">
                      <SignedMoneyInput id="ab" name="balance" placeholder="1.234,56" required />
                    </Field>
                    <SubmitButton className="w-full" size="lg">Speichern</SubmitButton>
                  </>
                )}
              </ActionForm>
              <Button variant="ghost" className="mt-2 w-full" onClick={next}>Überspringen</Button>
            </Card>
          )}

          {step === 8 && (
            <div className="pt-10 text-center">
              <div className="mx-auto mb-6 grid size-16 place-items-center rounded-3xl bg-success-soft text-success"><Home className="size-7" /></div>
              <h2 className="text-2xl font-semibold tracking-tight">Alles bereit</h2>
              <p className="mx-auto mt-2 max-w-sm text-[15px] text-muted">Dein persönliches Dashboard wartet. Wechsle jederzeit oben zwischen „Mein Bereich“ und eurem gemeinsamen Bereich.</p>
              <Button size="lg" className="mt-10 w-full max-w-xs" disabled={pending} onClick={finish}>Dashboard öffnen</Button>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
      {step > 1 && step < 8 && (
        <div className="mt-6 flex justify-between">
          <Button variant="ghost" onClick={() => (step === 5 && mode === "single" ? setStep(3) : step === 5 && !mode && initialHousehold ? setStep(2) : back())}><ArrowLeft /> Zurück</Button>
          {(step === 4 || step === 5 || step === 6) && <Button variant="ghost" onClick={() => setStep(step === 4 ? 5 : step + 1)}>Überspringen</Button>}
        </div>
      )}
    </div>
  );
}
