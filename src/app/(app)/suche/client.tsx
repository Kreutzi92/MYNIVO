"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { setScope } from "@/app/(app)/shell-actions";

export type Hit = { group: string; id: string; title: string; meta?: string; href: string; scope: "me" | "family" };

export function SearchResults({ hits, currentScope }: { hits: Hit[]; currentScope: "me" | "family" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const groups = [...new Set(hits.map((h) => h.group))];
  // Treffer aus dem anderen Bereich: erst Bereich wechseln, dann öffnen
  const open = (h: Hit) => start(async () => {
    if (h.scope !== currentScope) await setScope(h.scope);
    router.push(h.href);
  });
  return (
    <div className="space-y-5" aria-busy={pending}>
      {groups.map((g) => (
        <section key={g}>
          <h2 className="mb-2 text-sm font-semibold text-muted">{g}</h2>
          <Card className="divide-y divide-line overflow-hidden p-0">
            {hits.filter((h) => h.group === g).map((h) => (
              <button key={h.id} type="button" onClick={() => open(h)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-field">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{h.title}</span>
                  {h.meta && <span className="block truncate text-sm text-muted">{h.meta}</span>}
                </span>
                <span className={h.scope === "family" ? "rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary" : "rounded-full bg-field px-2 py-0.5 text-xs text-muted"}>
                  {h.scope === "family" ? "Haushalt" : "Privat"}
                </span>
                {pending ? <Loader2 className="size-4 animate-spin text-muted" /> : <ChevronRight className="size-4 text-muted" />}
              </button>
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}
