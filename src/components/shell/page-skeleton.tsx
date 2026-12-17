import { Skeleton } from "@/components/ui/skeleton";

/** Sofort sichtbarer Platzhalter während eine Seite lädt (Navigation fühlt sich direkt an). */
export function PageSkeleton({ header = true }: { header?: boolean }) {
  return (
    <div role="status" aria-label="Wird geladen">
      {header && (
        <div className="mb-6 space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-4 w-32" />
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Skeleton className="h-36" />
        <Skeleton className="h-36" />
        <Skeleton className="hidden h-36 xl:block" />
      </div>
      <Skeleton className="mt-4 h-64" />
      <span className="sr-only">Wird geladen …</span>
    </div>
  );
}
