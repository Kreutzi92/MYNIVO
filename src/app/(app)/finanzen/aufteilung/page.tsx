import { Users, ArrowRight, Info } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { loadFinance } from "@/lib/server/finance";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { settlements, splitAmount, type SplitModel } from "@/lib/finance/engine";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { FINANCE_MODEL_LABEL } from "@/lib/labels";
import { ModelSelect, MySplitForm } from "./client";

export const metadata = { title: "Aufteilung" };

const MODEL_HINT: Record<string, string> = {
  shared_pool: "Alles läuft über die gemeinsame Kasse. Ein Ausgleich ist nicht nötig – sichtbar ist, wer wie viel eingezahlt hat.",
  separate: "Jeder zahlt selbst. Gemeinsame Ausgaben werden gleichmäßig verteilt.",
  split_50_50: "Gemeinsame Ausgaben werden zu gleichen Teilen getragen.",
  income_based: "Jedes Mitglied trägt selbst seinen Prozentanteil ein. Einkommen werden nie gespeichert oder angezeigt.",
  custom_percent: "Jedes Mitglied trägt seinen vereinbarten Prozentanteil ein.",
  fixed_contribution: "Jedes Mitglied zahlt einen festen Monatsbeitrag; Ausgaben werden im Verhältnis der Beiträge verteilt.",
  per_bill: "Einzelne Rechnungen werden individuell aufgeteilt; ohne Aufteilung gilt eine gleichmäßige Verteilung.",
};

export default async function SplitPage() {
  const ctx = await getAppContext();
  if (ctx.scope !== "family" || !ctx.householdId) {
    return <Card><EmptyState icon={Users} title="Nur im Bereich „Unsere Familie“" text="Wechsle oben in den Haushaltsbereich, um die Aufteilung zu sehen." /></Card>;
  }
  const f = await loadFinance(ctx);
  const model = (ctx.household?.household.finance_model ?? "shared_pool") as SplitModel;
  const [{ data: dir }, { data: mem }] = await Promise.all([
    ctx.supabase.rpc("household_directory", { p_household: ctx.householdId }),
    ctx.supabase.from("household_members").select("user_id, split_percent, fixed_contribution_cents, role").eq("household_id", ctx.householdId).eq("status", "active"),
  ]);
  // Nur Erwachsene tragen Kosten (Kinder/Teens/Gäste nicht)
  const adults = (mem ?? []).filter((m) => ["owner", "admin", "adult"].includes(m.role));
  const name = new Map((dir ?? []).map((d) => [d.user_id, d.display_name ?? "Mitglied"]));
  const me = adults.find((m) => m.user_id === ctx.user.id);

  const accountIds = f.accounts.map((a) => a.account_id!);
  const { data: monthTx } = accountIds.length
    ? await ctx.supabase.from("transactions").select("id, owner_id, kind, status, amount_cents, booked_on, category_id, expense_splits(user_id, share_cents)")
        .in("account_id", accountIds).gte("booked_on", f.month.start).lte("booked_on", f.month.end).eq("status", "posted")
    : { data: [] };
  const contribCat = f.categories.find((c) => c.slug === "household_contribution")?.id;
  const txs = monthTx ?? [];
  const expenses = txs.filter((t) => t.kind === "expense" || t.kind === "refund");
  const sharedCosts = -expenses.reduce((s, t) => s + t.amount_cents, 0);

  // Soll-Anteile
  const members = adults.map((m) => ({ user_id: m.user_id, split_percent: m.split_percent == null ? null : Number(m.split_percent), fixed_contribution_cents: m.fixed_contribution_cents }));
  const share = new Map<string, number>(members.map((m) => [m.user_id, 0]));
  if (model === "per_bill") {
    for (const t of expenses) {
      const splits = (t.expense_splits ?? []) as { user_id: string; share_cents: number }[];
      const parts = splits.length ? new Map(splits.map((s) => [s.user_id, s.share_cents])) : splitAmount("split_50_50", -t.amount_cents, members);
      parts.forEach((v, k) => share.set(k, (share.get(k) ?? 0) + v));
    }
  } else {
    splitAmount(model, Math.max(0, sharedCosts), members).forEach((v, k) => share.set(k, v));
  }
  // Ist-Beiträge: Einzahlungen (Kategorie Haushaltsbeitrag) und Umbuchungen in Haushaltskonten
  const paid = new Map<string, number>(members.map((m) => [m.user_id, 0]));
  for (const t of txs) {
    const isContribution = (t.kind === "income" && t.category_id === contribCat) || (t.kind === "transfer" && t.amount_cents > 0);
    if (isContribution && paid.has(t.owner_id)) paid.set(t.owner_id, paid.get(t.owner_id)! + t.amount_cents);
  }
  const balances = new Map(members.map((m) => [m.user_id, (paid.get(m.user_id) ?? 0) - (share.get(m.user_id) ?? 0)]));
  const transfers = model === "shared_pool" ? [] : settlements(balances);
  const percentSum = members.reduce((s, m) => s + (m.split_percent ?? 0), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader><CardTitle>Finanzmodell</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <ModelSelect value={model} canEdit={ctx.level >= 4} labels={FINANCE_MODEL_LABEL} />
            <p className="flex gap-2 text-[13px] text-muted"><Info className="mt-0.5 size-4 shrink-0" />{MODEL_HINT[model]}</p>
            {(model === "income_based" || model === "custom_percent") && percentSum !== 100 && (
              <p className="rounded-xl bg-warning-soft px-3 py-2 text-[12px] text-warning num">Die Anteile ergeben zusammen {percentSum.toLocaleString("de-DE")} %. Es wird anteilig umgerechnet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>{formatDate(f.month.start)} – {formatDate(f.month.end)}</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="px-5 pb-3 text-[13px] text-muted num">Gemeinsame Ausgaben: <strong className="text-fg">{formatCents(sharedCosts)}</strong></div>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] num">
                <thead className="text-muted"><tr className="border-t border-line"><th className="px-5 py-2 text-left font-medium">Mitglied</th><th className="px-3 py-2 text-right font-medium">Anteil</th><th className="px-3 py-2 text-right font-medium">Eingezahlt</th><th className="px-5 py-2 text-right font-medium">Saldo</th></tr></thead>
                <tbody>
                  {members.map((m) => {
                    const b = balances.get(m.user_id) ?? 0;
                    return (
                      <tr key={m.user_id} className="border-t border-line">
                        <td className="px-5 py-2.5">{name.get(m.user_id)}{m.user_id === ctx.user.id && " (du)"}</td>
                        <td className="px-3 py-2.5 text-right">{formatCents(share.get(m.user_id) ?? 0)}</td>
                        <td className="px-3 py-2.5 text-right">{formatCents(paid.get(m.user_id) ?? 0)}</td>
                        <td className={`px-5 py-2.5 text-right font-medium ${b < 0 ? "text-danger" : b > 0 ? "text-success" : ""}`}>{formatCents(b, "EUR", { sign: true })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="px-5 py-3 text-[11px] text-muted">Eingezahlt = Einnahmen mit Kategorie „Haushaltsbeitrag“ und Umbuchungen auf Haushaltskonten durch das jeweilige Mitglied.</p>
          </CardContent>
        </Card>
        {transfers.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Vorgeschlagener Ausgleich</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {transfers.map((t, i) => (
                <p key={i} className="flex items-center gap-2 text-[14px] num">{name.get(t.from)} <ArrowRight className="size-4 text-muted" /> {name.get(t.to)}: <strong>{formatCents(t.amount_cents)}</strong></p>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
      {me && (
        <Card className="h-fit">
          <CardHeader><CardTitle>Dein Anteil</CardTitle></CardHeader>
          <CardContent>
            <MySplitForm percent={me.split_percent == null ? null : Number(me.split_percent)} fixedCents={me.fixed_contribution_cents} />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
