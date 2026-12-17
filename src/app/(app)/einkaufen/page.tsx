import Link from "next/link";
import { redirect } from "next/navigation";
import { ShoppingCart, ChevronRight } from "lucide-react";
import { getAppContext, scopeFilter } from "@/lib/server/context";
import { formatCents } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { ListDialog } from "./client";

export const metadata = { title: "Einkaufen" };

export default async function ShoppingPage({ searchParams }: PageProps<"/einkaufen">) {
  const sp = await searchParams;
  const ctx = await getAppContext();
  const { data: lists } = await scopeFilter(ctx.supabase.from("shopping_lists")
    .select("id, name, store, budget_cents, archived, shopping_items(id, checked, est_price_cents, actual_price_cents)"), ctx)
    .order("archived").order("position").order("created_at");
  const active = (lists ?? []).filter((l) => !l.archived);
  // Schnellaktion „Einkauf hinzufügen“: direkt in die erste aktive Liste
  if (sp.neu === "artikel" && active[0]) redirect(`/einkaufen/${active[0].id}?neu=artikel`);

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><ListDialog scope={ctx.scope} /></div>
      {!lists?.length ? (
        <Card><EmptyState icon={ShoppingCart} title="Noch keine Einkaufsliste" text={ctx.scope === "family" ? "Eine gemeinsame Liste – alle sehen Änderungen sofort." : "Lege deine erste Liste an."} /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((l) => {
            const open = l.shopping_items.filter((i) => !i.checked);
            const inCart = l.shopping_items.length - open.length;
            const est = open.reduce((s, i) => s + (i.actual_price_cents ?? i.est_price_cents ?? 0), 0);
            return (
              <Link key={l.id} href={`/einkaufen/${l.id}`} className={`group block rounded-[20px] ${l.archived ? "opacity-60" : ""}`}>
                <Card className="flex items-center gap-4 p-5 transition group-hover:shadow-float">
                  <div className="grid size-11 place-items-center rounded-2xl bg-primary-soft text-primary"><ShoppingCart className="size-5" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{l.name} {l.archived && <Badge>archiviert</Badge>}</p>
                    <p className="text-[12px] text-muted num">
                      {open.length} offen{inCart ? ` · ${inCart} im Korb` : ""}{l.store ? ` · ${l.store}` : ""}{est ? ` · ≈ ${formatCents(est)}` : ""}
                    </p>
                  </div>
                  <ChevronRight className="size-4 text-muted" />
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
