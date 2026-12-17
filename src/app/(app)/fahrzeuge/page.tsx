import Link from "next/link";
import { AlertTriangle, Car, ChevronRight, Gauge, Fuel } from "lucide-react";
import { getAppContext, scopeFilter } from "@/lib/server/context";
import { addDays, formatDate, todayIn } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { averageConsumption, currentOdometer, dueStatus, FUEL_LABEL, type FuelType } from "@/lib/vehicles";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { VehicleDialog } from "./client";
import { yearlyCents } from "@/lib/finance/fixed-costs";

export const metadata = { title: "Fahrzeuge" };

export default async function VehiclesPage() {
  const ctx = await getAppContext();
  const today = todayIn(ctx.settings.timezone);
  const { data } = await scopeFilter(
    ctx.supabase.from("vehicles").select("*, fuel_entries(filled_on, odometer_km, liters, kwh, total_cents, full_tank), maintenance_entries(done_on, odometer_km, cost_cents), recurring_transactions(amount_cents, frequency, interval_count)"), ctx,
  ).order("archived").order("name");
  const vehicles = data ?? [];
  const canWrite = ctx.scope === "me" || ctx.level >= 3;
  return (
    <div>
      <PageHeader title="Fahrzeuge" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} actions={canWrite ? <VehicleDialog scope={ctx.scope} /> : undefined} />
      {!vehicles.length ? (
        <Card><EmptyState icon={Car} title="Noch kein Fahrzeug" text="Tankungen, Verbrauch, Werkstatt, HU und Kosten pro Kilometer – alles an einem Ort." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {vehicles.map((v) => {
            const fuel = (v.fuel_entries ?? []).map((f) => ({ ...f, liters: f.liters === null ? null : Number(f.liters), kwh: f.kwh === null ? null : Number(f.kwh), total_cents: Number(f.total_cents) }));
            const contracts = (v.recurring_transactions ?? []).map((r) => ({ ...r, amount_cents: Number(r.amount_cents) }));
            const unit = v.fuel_type === "electric" ? "kwh" : "l";
            const avg = averageConsumption(fuel, unit);
            const odo = currentOdometer(v.initial_odometer_km, [...fuel.map((f) => f.odometer_km), ...(v.maintenance_entries ?? []).map((m) => m.odometer_km)]);
            const from = addDays(today, -364);
            const spent = fuel.filter((f) => f.filled_on >= from).reduce((s, f) => s + f.total_cents, 0) + (v.maintenance_entries ?? []).filter((m) => m.done_on >= from).reduce((s, m) => s + Number(m.cost_cents), 0)
              + (contracts.length ? contracts.reduce((s, r) => s - yearlyCents(r), 0) : Number(v.insurance_yearly_cents ?? 0) + Number(v.tax_yearly_cents ?? 0));
            const hu = dueStatus(v.hu_due, today);
            const service = dueStatus(v.service_due, today);
            const warn = hu === "overdue" || hu === "soon" || service === "overdue" || service === "soon" || (v.service_due_km && odo >= v.service_due_km - 1000);
            return (
              <Link key={v.id} href={`/fahrzeuge/${v.id}`} className={v.archived ? "opacity-60" : undefined}>
                <Card className="h-full p-5 transition hover:shadow-md">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><Car className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{v.name}</p>
                      <p className="truncate text-[12px] text-muted">{[v.make, v.model].filter(Boolean).join(" ") || FUEL_LABEL[v.fuel_type as FuelType]}{v.plate ? ` · ${v.plate}` : ""}</p>
                    </div>
                    {v.archived ? <Badge>archiviert</Badge> : <ChevronRight className="size-4 text-muted" />}
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
                    <div><dt className="flex items-center gap-1 text-muted"><Gauge className="size-3.5" /> Stand</dt><dd className="font-medium num">{odo.toLocaleString("de-DE")} km</dd></div>
                    <div><dt className="flex items-center gap-1 text-muted"><Fuel className="size-3.5" /> Ø</dt><dd className="font-medium num">{avg !== null ? `${avg.toLocaleString("de-DE", { maximumFractionDigits: 1 })} ${unit === "kwh" ? "kWh" : "l"}` : "–"}</dd></div>
                    <div><dt className="text-muted">12 Monate</dt><dd className="font-medium num">{formatCents(spent)}</dd></div>
                  </dl>
                  {warn && !v.archived && (
                    <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-warning-soft px-3 py-2 text-[12px] text-warning">
                      <AlertTriangle className="size-3.5" />
                      {hu === "overdue" ? `HU überfällig seit ${formatDate(v.hu_due!)}` : hu === "soon" ? `HU fällig ${formatDate(v.hu_due!)}`
                        : service === "overdue" ? "Service überfällig" : service === "soon" ? `Service fällig ${formatDate(v.service_due!)}` : `Service bei ${v.service_due_km!.toLocaleString("de-DE")} km`}
                    </p>
                  )}
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
