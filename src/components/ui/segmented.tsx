"use client";
import { motion } from "motion/react";
import { useId } from "react";
import { cn } from "@/lib/utils";

export function Segmented<T extends string>({ value, onChange, options, className, size = "md", label }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: React.ReactNode }[];
  className?: string; size?: "sm" | "md"; label: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cn("relative inline-flex rounded-xl bg-field p-1", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={active} onClick={() => onChange(o.value)}
            className={cn("relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] font-medium transition-colors",
              size === "sm" ? "h-7 px-2.5 text-[12px]" : "h-8 px-2.5 text-[12.5px] sm:px-3.5 sm:text-[13px]",
              active ? "text-fg" : "text-muted hover:text-fg")}>
            {active && (
              <motion.span layoutId={`seg-${id}`} className="absolute inset-0 -z-10 rounded-[10px] bg-card shadow-soft"
                transition={{ type: "spring", stiffness: 500, damping: 38 }} />
            )}
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
