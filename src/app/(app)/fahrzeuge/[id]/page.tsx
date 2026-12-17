import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { getAppContext, sharedOrMine } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { PageHeader } from "@/components/shell/page-header";
import { VehicleDetail } from "../client";
import { VehicleContracts, type VehicleContract } from "./contracts";
import { yearlyCents } from "@/lib/finance/fixed-costs";

export const metadata = { title: "Fahrzeug" };

export default async function VehiclePage({ params }: PageProps<"/fahrzeuge/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getAppContext();
  const sb = ctx.supabase;
  const { data: v } = await sb.from("vehicles").select("*").eq("id", id).maybeSingle();
  if (!v) notFound();
  const family = !!v.household_id;
  let accQ = sb.from("account_balances").select("account_id, name, household_id").eq("archived", false);
  // Gemeinsames Fahrzeug: gemeinsame Konten + eigene private (🔒) – getankt wird oft privat
  accQ = family ? accQ.or(sharedOrMine(v.household_id!)) : accQ.is("household_id", null).eq("owner_id", ctx.user.id);
  const financeOk = !(family && ctx.level < 3);
  const [{ data: fuel }, { data: maint }, { data: accounts }, { data: recs }, { data: cats }] = await Promise.all([
    sb.from("fuel_entries").select("id, filled_on, odometer_km, liters, kwh, total_cents, full_tank, transaction_id").eq("vehicle_id", id).order("odometer_km", { ascending: false }),
    sb.from("maintenance_entries").select("id, done_on, kind, odometer_km, cost_cents, note, next_due, transaction_id").eq("vehicle_id", id).order("done_on", { ascending: false }),
    financeOk ? accQ.order("name") : Promise.resolve({ data: [] }),
    financeOk ? sb.from("recurring_transactions").select("*").eq("vehicle_id", id).order("name") : Promise.resolve({ data: [] }),
    financeOk ? sb.from("transaction_categories").select("id, name, kind, parent_id").order("name") : Promise.resolve({ data: [] }),
  ]);
  const privAcc = new Set((accounts ?? []).filter((a) => !a.household_id).map((a) => a.account_id));
  const contracts: VehicleContract[] = (recs ?? []).map((r) => ({ ...r, amount_cents: Number(r.amount_cents), private: family && privAcc.has(r.account_id) }));
  const contractYearly = contracts.reduce((s, r) => s - yearlyCents(r), 0);
  const accountOpts = (accounts ?? []).map((a) => ({ id: a.account_id!, name: `${family && !a.household_id ? "🔒 " : ""}${a.name!}` }));
  const today = todayIn(ctx.settings.timezone);
  const canWrite = v.household_id ? ctx.level >= 2 : v.owner_id === ctx.user.id;
  return (
    <div>
      <Link href="/fahrzeuge" className="mb-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><ChevronLeft className="size-4" /> Fahrzeuge</Link>
      <PageHeader title={v.name} subtitle={[v.make, v.model, v.plate].filter(Boolean).join(" · ") || undefined} />
      <VehicleDetail
        v={{ ...v, insurance_yearly_cents: v.insurance_yearly_cents === null ? null : Number(v.insurance_yearly_cents), tax_yearly_cents: v.tax_yearly_cents === null ? null : Number(v.tax_yearly_cents) }}
        today={today}
        contractYearlyCents={contracts.length ? contractYearly : null}
        canWrite={canWrite}
        scope={family ? "family" : "me"}
        accounts={accountOpts}
        fuel={(fuel ?? []).map((f) => ({ ...f, liters: f.liters === null ? null : Number(f.liters), kwh: f.kwh === null ? null : Number(f.kwh), total_cents: Number(f.total_cents) }))}
        maintenance={(maint ?? []).map((m) => ({ ...m, kind: m.kind as "inspection" | "hu" | "repair" | "tires" | "oil" | "other", cost_cents: Number(m.cost_cents) }))}
      />
      {financeOk && (
        <div className="mt-4">
          <VehicleContracts vehicle={{ id: v.id, name: v.name }} contracts={contracts} accounts={accountOpts} categories={cats ?? []} today={today} canWrite={canWrite}
            legacy={{ insurance: v.insurance_yearly_cents === null ? null : Number(v.insurance_yearly_cents), tax: v.tax_yearly_cents === null ? null : Number(v.tax_yearly_cents) }} />
        </div>
      )}
    </div>
  );
}
