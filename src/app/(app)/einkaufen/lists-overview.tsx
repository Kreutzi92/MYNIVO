"use client";
import Link from "next/link";
import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ShoppingCart, ChevronRight } from "lucide-react";
import { useShoppingLists } from "@/lib/data/hooks";
import { useDataParams } from "@/components/providers/app-data";
import { formatCents } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { PrivateBadge } from "@/components/ui/private-badge";
import { PageSkeleton } from "@/components/shell/page-skeleton";
import { LoadError } from "@/components/shell/load-error";
import { ListDialog } from "./client";

/** Einkaufslisten – rendert sofort aus dem lokalen Bestand. */
export function ListsOverview() {
  const p = useDataParams();
  const router = useRouter();
  const sp = useSearchParams();
  const { data: lists, isError } = useShoppingLists();
  const firstActive = lists?.find((l) => !l.archived)?.id;
  const quickAdd = sp.get("neu") === "artikel";
  // Schnellaktion „Einkauf hinzufügen“: direkt in die erste aktive Liste
  useEffect(() => { if (quickAdd && firstActive) router.replace(`/einkaufen/${firstActive}?neu=artikel`); }, [quickAdd, firstActive, router]);

  if (!lists) return isError ? <LoadError /> : <PageSkeleton header={false} />;
  return (
    <div className="space-y-4">
      <div className="flex justify-end"><ListDialog scope={p.scope} /></div>
      {!lists.length ? (
        <Card><EmptyState icon={ShoppingCart} title="Noch keine Einkaufsliste" text={p.scope === "family" ? "Eine gemeinsame Liste – alle sehen Änderungen sofort." : "Lege deine erste Liste an."} /></Card>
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
                    <p className="flex items-center gap-1.5 truncate font-medium">{p.scope === "family" && !l.household_id && <PrivateBadge />}<span className="truncate">{l.name}</span> {l.archived && <Badge>archiviert</Badge>}</p>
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
