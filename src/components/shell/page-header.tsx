import { cn } from "@/lib/utils";

/**
 * Seitentitel im Stil „Fixkosten & *Abos*“: das letzte Wort als kursiver Serif-Akzent.
 * Einwortige Titel bleiben schlicht. `accent` überschreibt die automatische Wahl.
 */
export function AccentTitle({ title, accent, className }: { title: string; accent?: string | false; className?: string }) {
  const words = title.trim().split(/\s+/);
  const acc = accent === false ? null : accent ?? (words.length > 1 ? words[words.length - 1] : null);
  const i = acc ? title.lastIndexOf(acc) : -1;
  return (
    <h1 className={cn("text-[30px] font-semibold leading-[1.05] tracking-[-0.03em] lg:text-[40px]", className)}>
      {i < 0 ? title : <>{title.slice(0, i)}<span className="accent-word pr-1 text-[1.08em]">{acc}</span>{title.slice(i + acc!.length)}</>}
    </h1>
  );
}

export function PageHeader({ title, subtitle, actions, className, accent, eyebrow }: {
  title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string; accent?: string | false; eyebrow?: React.ReactNode;
}) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-3 lg:mb-8", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <AccentTitle title={title} accent={accent} />
        {subtitle && <p className="mt-2 text-[14px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Kleiner Status-Chip über Titeln, z. B. „● 3 Termine heute“. */
export function Eyebrow({ children, tone = "success" }: { children: React.ReactNode; tone?: "success" | "primary" | "warning" | "danger" }) {
  const dot = { success: "bg-success", primary: "bg-primary", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <span className="glass-card inline-flex items-center gap-2 rounded-full px-3 py-1 text-[12px] font-medium">
      <span className={cn("size-1.5 rounded-full", dot)} aria-hidden />{children}
    </span>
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
