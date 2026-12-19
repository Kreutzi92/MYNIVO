import { useId } from "react";
import { cn } from "@/lib/utils";

/** MYNIVO-Bildmarke: drei aufsteigende Ebenen („Niveaus“) und ein Fixpunkt. */
export function LogoMark({ className, title = "MYNIVO" }: { className?: string; title?: string }) {
  // Eigene ID pro Instanz: eine versteckte Kopie (z. B. Desktop-Leiste) würde sonst den Verlauf „verschlucken“
  const gid = `mynivo-mark-${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 512 512" className={cn("size-8", className)} role="img" aria-label={title}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--accent-2, var(--primary))" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="116" fill={`url(#${gid})`} />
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
      <span className="brand-gradient text-[17px] font-semibold tracking-[0.08em]">MYNIVO</span>
    </span>
  );
}
