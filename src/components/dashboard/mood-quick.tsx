"use client";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { MOODS } from "@/lib/health";
import { cn } from "@/lib/utils";
import { quickMood } from "@/app/(app)/gesundheit/actions";

export function MoodQuick({ current, today }: { current: number | null; today: string }) {
  const [value, setValue] = useOptimistic(current);
  const [, start] = useTransition();
  return (
    <div>
      <div role="radiogroup" aria-label="Stimmung" className="flex justify-between gap-1.5">
        {MOODS.map((m) => (
          <button key={m.value} role="radio" aria-checked={value === m.value} aria-label={m.label}
            onClick={() => start(async () => {
              setValue(m.value);
              const r = await quickMood(m.value, today);
              if (!r.ok) toast.error(r.error);
            })}
            className={cn("flex flex-1 flex-col items-center gap-1 rounded-2xl py-2.5 transition",
              value === m.value ? "bg-primary-soft ring-2 ring-primary/40" : "bg-field/60 hover:bg-field")}>
            <m.Face className="size-7" style={{ color: m.color }} />
            <span className="text-[10.5px] font-medium text-muted">{m.short}</span>
          </button>
        ))}
      </div>
      {value && <p className="mt-3 text-[12px] text-muted">Gespeichert. Details im <a className="text-primary" href="/gesundheit?neu=checkin">Check-in</a>.</p>}
    </div>
  );
}
