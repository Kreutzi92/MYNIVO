import { Receipt, TrendingDown, TrendingUp } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { formatCents } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata = { title: "Verlauf & Preise" };

export default async function HistoryPage() {
  const ctx = await getAppContext();
  const fam = ctx.scope === "family" ? ctx.householdId : null;
  const [{ data: receipts }, { data: prices }] = await Promise.all([
    (fam ? ctx.supabase.from("shopping_receipts").select("*").eq("household_id", fam)
      : ctx.supabase.from("shopping_receipts").select("*").is("household_id", null)).order("purchased_at", { ascending: false }).limit(30),
    (fam ? ctx.supabase.from("products").select("id, name, last_price_cents, product_prices(price_cents, store, observed_on)").eq("household_id", fam)
      : ctx.supabase.from("products").select("id, name, last_price_cents, product_prices(price_cents, store, observed_on)").is("household_id", null).eq("owner_id", ctx.user.id))
      .not("last_price_cents", "is", null).order("name").limit(200),
  ]);
  const month = new Date().toISOString().slice(0, 7);
  const monthSum = (receipts ?? []).filter((r) => r.purchased_at.startsWith(month)).reduce((s, r) => s + r.total_cents, 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>Einkäufe</CardTitle><p className="text-[12px] text-muted num">Diesen Monat: {formatCents(monthSum)}</p></CardHeader>
        <CardContent className="divide-y divide-line p-0">
          {!receipts?.length && <EmptyState icon={Receipt} title="Noch keine abgeschlossenen Einkäufe" text="Nach „Einkauf abschließen“ erscheinen sie hier – mit Artikeln und Betrag." />}
          {receipts?.map((r) => {
            const items = (r.items as { name: string; quantity: number; unit: string | null }[]) ?? [];
            return (
              <details key={r.id} className="group px-5 py-3">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                  <span><span className="font-medium">{r.store || "Einkauf"}</span><span className="block text-[12px] text-muted">{formatDate(r.purchased_at.slice(0, 10))} · {items.length} Artikel{r.transaction_id ? " · gebucht" : ""}</span></span>
                  <span className="num font-medium">{formatCents(r.total_cents)}</span>
                </summary>
                <ul className="mt-2 text-[13px] text-muted">{items.map((i, k) => <li key={k}>{Number(i.quantity) !== 1 || i.unit ? `${Number(i.quantity).toLocaleString("de-DE")} ${i.unit ?? "×"} ` : ""}{i.name}</li>)}</ul>
              </details>
            );
          })}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Preisverlauf</CardTitle><p className="text-[12px] text-muted">Aus euren eigenen Einkäufen – keine externen Preisdaten.</p></CardHeader>
        <CardContent className="divide-y divide-line p-0">
          {!prices?.length && <p className="px-5 py-4 text-[13px] text-muted">Trage beim Einkaufen Preise ein, um Preisentwicklungen zu sehen.</p>}
          {prices?.map((p) => {
            const hist = [...(p.product_prices ?? [])].sort((a, b) => a.observed_on.localeCompare(b.observed_on));
            const min = hist.length ? Math.min(...hist.map((h) => h.price_cents)) : null;
            const prev = hist.length > 1 ? hist[hist.length - 2].price_cents : null;
            const last = p.last_price_cents!;
            const cheapest = hist.find((h) => h.price_cents === min);
            return (
              <div key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate font-medium">{p.name}</p>
                  {min != null && min < last && <p className="text-[12px] text-muted num">Günstigster: {formatCents(min)}{cheapest?.store ? ` bei ${cheapest.store}` : ""}</p>}
                </div>
                <div className="flex items-center gap-1.5 num">
                  {prev != null && prev !== last && (prev < last
                    ? <TrendingUp className="size-4 text-danger" aria-label="teurer geworden" />
                    : <TrendingDown className="size-4 text-success" aria-label="günstiger geworden" />)}
                  <span className="font-medium">{formatCents(last)}</span>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
