import { cn } from "@/lib/utils";

/** MYNIVO-Bildmarke: drei aufsteigende Ebenen („Niveaus“) und ein Fixpunkt. */
export function LogoMark({ className, title = "MYNIVO" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 512 512" className={cn("size-8", className)} role="img" aria-label={title}>
      <rect width="512" height="512" rx="116" fill="var(--primary)" />
      <rect x="136" y="300" width="240" height="44" rx="22" fill="#fff" />
      <rect x="136" y="222" width="168" height="44" rx="22" fill="#fff" fillOpacity=".72" />
      <rect x="136" y="144" width="96" height="44" rx="22" fill="#fff" fillOpacity=".44" />
      <circle cx="354" cy="166" r="22" fill="#fff" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className="size-8" title="" />
      <span className="text-[17px] font-semibold tracking-[0.08em]">MYNIVO</span>
    </span>
  );
}
