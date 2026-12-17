"use client";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowDownLeft, ArrowUpRight, ShoppingCart, CalendarPlus, ListPlus, Scale, Smile, StickyNote, FileUp, Plus,
} from "lucide-react";
import { useState } from "react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const QUICK_ACTIONS = [
  { label: "Ausgabe erfassen", href: "/finanzen?neu=ausgabe", icon: ArrowUpRight, tone: "text-danger bg-danger-soft" },
  { label: "Einnahme erfassen", href: "/finanzen?neu=einnahme", icon: ArrowDownLeft, tone: "text-success bg-success-soft" },
  { label: "Einkauf hinzufügen", href: "/einkaufen?neu=artikel", icon: ShoppingCart, tone: "text-primary bg-primary-soft" },
  { label: "Termin erstellen", href: "/kalender?neu=termin", icon: CalendarPlus, tone: "text-info bg-info-soft" },
  { label: "Aufgabe erstellen", href: "/aufgaben?neu=aufgabe", icon: ListPlus, tone: "text-primary bg-primary-soft" },
  { label: "Gewicht eintragen", href: "/gesundheit?neu=gewicht", icon: Scale, tone: "text-warning bg-warning-soft" },
  { label: "Stimmung erfassen", href: "/gesundheit?neu=checkin", icon: Smile, tone: "text-success bg-success-soft" },
  { label: "Notiz erstellen", href: "/notizen?neu=notiz", icon: StickyNote, tone: "text-warning bg-warning-soft" },
  { label: "Dokument hochladen", href: "/dokumente?neu=dokument", icon: FileUp, tone: "text-info bg-info-soft" },
] as const;

export function QuickActionGrid({ onPick }: { onPick?: () => void }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {QUICK_ACTIONS.map((a, i) => (
        <motion.div key={a.href} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.02 }}>
          <Link href={a.href} onClick={onPick}
            className="flex h-full flex-col items-center gap-2 rounded-2xl bg-field/60 px-2 py-3.5 text-center text-[12px] font-medium leading-tight hover:bg-field">
            <span className={cn("grid size-10 place-items-center rounded-xl", a.tone)}><a.icon className="size-[18px]" aria-hidden /></span>
            {a.label}
          </Link>
        </motion.div>
      ))}
    </div>
  );
}

export function QuickActionButton({ className, variant = "fab" }: { className?: string; variant?: "fab" | "inline" }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {variant === "fab" ? (
          <button aria-label="Schnellaktionen öffnen"
            className={cn("grid size-14 -translate-y-3 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--primary),var(--accent-2))] text-white shadow-[var(--glow)] ring-1 ring-white/25 transition-transform active:scale-95", className)}>
            <Plus className="size-6" strokeWidth={2.4} />
          </button>
        ) : (
          <button className={cn("inline-flex h-9 items-center gap-2 rounded-xl bg-primary px-3.5 text-[13px] font-medium text-primary-fg shadow-soft hover:brightness-110", className)}>
            <Plus className="size-4" /> Neu
          </button>
        )}
      </DialogTrigger>
      <DialogContent title="Schnell erfassen">
        <QuickActionGrid onPick={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
