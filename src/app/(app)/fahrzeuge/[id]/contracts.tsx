import { FileText, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PrivateBadge } from "@/components/ui/private-badge";
import { RecurringActions, RecurringDialog, type RecurringPreset, type RecurringRow } from "@/components/finance/forms";
import { contractDates, noticeLabel } from "@/lib/finance/contracts";
import { monthlyCents, yearlyCents } from "@/lib/finance/fixed-costs";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { FREQ_LABEL } from "@/lib/labels";

type Opt = { id: string; name: string };
type Cat = { id: string; name: string; kind: string; parent_id: string | null };
export type VehicleContract = RecurringRow & { private?: boolean };

/** Laufende Kosten eines Fahrzeugs: Versicherung, Steuer, Leasing … – jeweils ein Fixkosten-Eintrag mit vehicle_id. */
export function VehicleContracts({ vehicle, contracts, accounts, categories, today, canWrite, legacy }: {
  vehicle: Opt; contracts: VehicleContract[]; accounts: Opt[]; categories: Cat[]; today: string; canWrite: boolean;
  legacy: { insurance: number | null; tax: number | null };
}) {
  const year = today.slice(0, 4);
  const yearly = contracts.reduce((s, r) => s - yearlyCents(r), 0);
  const has = (t: string) => contracts.some((c) => c.obligation_type === t);
  const base = { vehicle_id: vehicle.id, start_date: today };
  const presets: { label: string; preset: RecurringPreset }[] = [
    { label: "Kfz-Versicherung", preset: { ...base, name: "Kfz-Versicherung", obligation_type: "insurance", frequency: "yearly", contract_end: `${year}-12-31`, notice_months: 1 } },
    { label: "Kfz-Steuer", preset: { ...base, name: "Kfz-Steuer", obligation_type: "vehicle", frequency: "yearly" } },
    { label: "Leasing / Finanzierung", preset: { ...base, name: "Leasing", obligation_type: "loan", frequency: "monthly" } },
    { label: "Schutzbrief / Automobilclub", preset: { ...base, name: "Schutzbrief", obligation_type: "membership", frequency: "yearly", notice_months: 3 } },
  ];
  // Alte Freitextfelder am Fahrzeug → einmalig als echten Vertrag übernehmen
  const takeOver: { label: string; preset: RecurringPreset }[] = [];
  if (legacy.insurance && !has("insurance")) takeOver.push({ label: "Versicherung", preset: { ...presets[0].preset, amount_cents: -legacy.insurance } });
  if (legacy.tax && !has("vehicle")) takeOver.push({ label: "Steuer", preset: { ...presets[1].preset, amount_cents: -legacy.tax } });
  const formProps = { accounts, categories, today, openParam: null };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2"><FileText className="size-4 text-muted" /> Verträge & laufende Kosten</CardTitle>
        {contracts.length > 0 && <p className="text-[13px] text-muted num">{formatCents(Math.round(yearly / 12))}/Monat · {formatCents(yearly)}/Jahr</p>}
      </CardHeader>
      <CardContent className="space-y-3">
        {takeOver.length > 0 && canWrite && accounts.length > 0 && (
          <div className="rounded-2xl bg-primary-soft px-3.5 py-3 text-[13.5px]">
            <p>Hier stehen noch Beträge ohne Vertrag ({takeOver.map((t) => t.label).join(" & ")}). Als Vertrag übernehmen – dann erscheinen sie in Fixkosten, Prognose, Kalender und du wirst an die Kündigungsfrist erinnert.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {takeOver.map((t) => (
                <RecurringDialog key={t.label} {...formProps} preset={t.preset} title={`${t.label} übernehmen`} description="Prüf Betrag, Konto und Vertragsende – dann speichern."
                  trigger={<Button size="sm" variant="secondary">{t.label} übernehmen</Button>} />
              ))}
            </div>
          </div>
        )}
        {contracts.length === 0 && takeOver.length === 0 && (
          <p className="text-[13.5px] text-muted">Noch keine Verträge. Trag Versicherung, Steuer oder Leasing hier ein – sie zählen automatisch in Fixkosten, Prognose und Fahrzeugkosten.</p>
        )}
        {contracts.length > 0 && (
          <ul className="divide-y divide-border">
            {contracts.map((r) => {
              const d = contractDates(r.contract_end, r.notice_months ?? null, today);
              const urgent = d && d.days_left <= 30;
              return (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium">{r.name}{r.private && <PrivateBadge />}</p>
                    <p className="text-[12.5px] text-muted num">
                      {formatCents(Math.abs(r.amount_cents))} {FREQ_LABEL[r.frequency]?.toLowerCase() ?? r.frequency}
                      {d ? <> · <span className={urgent ? "font-medium text-danger" : undefined}>kündbar bis {formatDate(d.deadline)}</span> ({noticeLabel(r.notice_months ?? null)})</>
                        : r.contract_end ? <> · endet {formatDate(r.contract_end)}</> : null}
                    </p>
                  </div>
                  <p className="text-right text-[13px] num">{formatCents(Math.abs(monthlyCents(r)))}<span className="text-muted">/M</span></p>
                  {canWrite && <RecurringActions r={r} accounts={accounts} categories={categories} today={today} />}
                </li>
              );
            })}
          </ul>
        )}
        {canWrite && accounts.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {presets.map((p) => (
              <RecurringDialog key={p.label} {...formProps} preset={p.preset} title={p.label} description={`Wird mit ${vehicle.name} verknüpft und zählt in Fixkosten & Prognose.`}
                trigger={<Button size="sm" variant="ghost"><Plus /> {p.label}</Button>} />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
