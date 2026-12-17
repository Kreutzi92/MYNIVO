import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Markiert private Einträge im gemeinsamen Bereich: nur die Besitzerin sieht sie. */
export function PrivateBadge({ className, label = false }: { className?: string; label?: boolean }) {
  return (
    <span title="Privat – nur für dich sichtbar" aria-label="Privat – nur für dich sichtbar"
      className={cn("inline-flex shrink-0 items-center gap-1 align-middle text-[11px] font-medium text-muted", className)}>
      <Lock className="size-3" aria-hidden />{label && "Privat"}
    </span>
  );
}
