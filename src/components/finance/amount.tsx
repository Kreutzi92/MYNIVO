import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Amount({ cents, className, sign = true, kind }: { cents: number; className?: string; sign?: boolean; kind?: string }) {
  const tone = kind === "transfer" ? "text-muted" : cents > 0 ? "text-success" : "text-fg";
  return <span className={cn("num font-medium", tone, className)}>{formatCents(cents, "EUR", { sign: sign && kind !== "transfer" })}</span>;
}
