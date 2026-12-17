"use client";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function Progress({ value, tone = "primary", className, label }: {
  value: number; tone?: "primary" | "success" | "warning" | "danger"; className?: string; label?: string;
}) {
  const reduce = useReducedMotion();
  const pct = Math.max(0, Math.min(100, value));
  const color = { primary: "bg-primary text-primary", success: "bg-success text-success", warning: "bg-warning text-warning", danger: "bg-danger text-danger" }[tone];
  return (
    <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-field", className)}>
      <motion.div className={cn("neon-bar h-full rounded-full", color)}
        initial={reduce ? false : { width: 0 }} animate={{ width: `${pct}%` }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }} />
    </div>
  );
}

export function Ring({ value, size = 56, stroke = 6, tone = "primary", children }: {
  value: number; size?: number; stroke?: number; tone?: "primary" | "success" | "warning" | "danger"; children?: React.ReactNode;
}) {
  const reduce = useReducedMotion();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value));
  const color = { primary: "var(--primary)", success: "var(--success)", warning: "var(--warning)", danger: "var(--danger)" }[tone];
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--field)" strokeWidth={stroke} fill="none" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none"
          strokeLinecap="round" strokeDasharray={c}
          initial={reduce ? false : { strokeDashoffset: c }} animate={{ strokeDashoffset: c - (pct / 100) * c }}
          transition={{ type: "spring", stiffness: 80, damping: 18 }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-[12px] font-semibold num">{children}</div>
    </div>
  );
}
