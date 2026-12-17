/* eslint-disable @next/next/no-img-element -- signierte, kurzlebige Storage-URLs */
import { cn } from "@/lib/utils";

export function Avatar({ name, url, color = "#6366F1", size = 32, className }: {
  name: string; url?: string | null; color?: string; size?: number; className?: string;
}) {
  const initials = name.split(/\s+/).map((p) => p[0]).filter(Boolean).slice(0, 2).join("").toUpperCase() || "?";
  return url ? (
    <img src={url} alt="" width={size} height={size} className={cn("rounded-full object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span aria-hidden className={cn("inline-grid place-items-center rounded-full font-semibold text-white", className)}
      style={{ width: size, height: size, background: color, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}
