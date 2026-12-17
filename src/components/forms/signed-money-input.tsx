"use client";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Betragsfeld mit Vorzeichen-Umschalter. iOS zeigt bei inputMode="decimal" keine
 * Minus-Taste – deshalb wird das Vorzeichen per Knopf gewählt und als ein Wert
 * (z. B. "-1.234,56") im versteckten Feld `name` übermittelt.
 */
export function SignedMoneyInput({ id, name, defaultCents, placeholder = "0,00", negativeLabel = "Im Minus", required }: {
  id: string; name: string; defaultCents?: number | null; placeholder?: string; negativeLabel?: string; required?: boolean;
}) {
  const initial = defaultCents ?? null;
  const [negative, setNegative] = useState((initial ?? 0) < 0);
  const [value, setValue] = useState(initial === null ? "" : (Math.abs(initial) / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  // Ein eingetipptes Minus (Hardware-Tastatur) wird in den Umschalter übernommen
  const onChange = (v: string) => {
    const t = v.trimStart();
    if (/^[-−]/.test(t)) { setNegative(true); setValue(t.replace(/^[-−]\s*/, "")); }
    else setValue(v);
  };
  const raw = value.trim();
  return (
    <div className="flex gap-2">
      <button type="button" aria-pressed={negative} aria-label={negative ? "Betrag ist negativ – auf positiv umschalten" : "Betrag ist positiv – auf negativ umschalten"}
        onClick={() => setNegative((n) => !n)}
        className={cn("grid h-11 w-12 shrink-0 place-items-center rounded-xl border transition-colors active:scale-95",
          negative ? "border-danger/40 bg-danger-soft text-danger" : "border-line bg-field text-success")}>
        {negative ? <Minus className="size-5" /> : <Plus className="size-5" />}
      </button>
      <div className="relative flex-1">
        <Input id={id} inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)}
          required={required} className={cn("num pr-8", negative && "text-danger")} />
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted">€</span>
      </div>
      <input type="hidden" name={name} value={raw ? `${negative ? "-" : ""}${raw}` : ""} />
      {negative && <span className="sr-only">{negativeLabel}</span>}
    </div>
  );
}
