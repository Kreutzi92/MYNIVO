import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, actions, className }: {
  title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold tracking-tight lg:text-[26px]">{title}</h1>
        {subtitle && <p className="mt-0.5 text-[14px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ScopeBadge({ scope, householdName }: { scope: "me" | "family"; householdName?: string | null }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[12px] font-medium",
      scope === "family" ? "bg-primary-soft text-primary" : "bg-field text-muted")}>
      <span className={cn("size-1.5 rounded-full", scope === "family" ? "bg-primary" : "bg-muted")} />
      {scope === "family" ? <>{householdName ?? "Unsere Familie"} · gemeinsam<span className="font-normal opacity-75">· 🔒 = nur für dich</span></> : "Privat · nur für dich"}
    </span>
  );
}
