import { Package } from "lucide-react";
import { getAppContext, scopeFilter } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { InventoryDialog, InventoryList } from "./client";

export const metadata = { title: "Vorrat" };

export default async function InventoryPage() {
  const ctx = await getAppContext();
  const [{ data: inv }, { data: lists }] = await Promise.all([
    scopeFilter(ctx.supabase.from("inventory").select("id, name, quantity, unit, min_quantity, best_before, location"), ctx).order("name"),
    scopeFilter(ctx.supabase.from("shopping_lists").select("id, name").eq("archived", false), ctx).order("position"),
  ]);
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><InventoryDialog scope={ctx.scope} /></div>
      {!inv?.length ? (
        <Card><EmptyState icon={Package} title="Noch kein Vorrat erfasst" text="Mindestmengen festlegen – MYNIVO erinnert dich, wenn etwas knapp wird oder bald abläuft." /></Card>
      ) : (
        <InventoryList items={inv.map((i) => ({ ...i, quantity: Number(i.quantity), min_quantity: i.min_quantity == null ? null : Number(i.min_quantity) }))}
          lists={lists ?? []} today={todayIn(ctx.settings.timezone)} scope={ctx.scope} />
      )}
    </div>
  );
}
