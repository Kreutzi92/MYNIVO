"use client";
import { useEffect, useState } from "react";

function greet(h: number) {
  if (h >= 5 && h < 11) return "Guten Morgen";
  if (h >= 11 && h < 17) return "Guten Tag";
  if (h >= 17 && h < 22) return "Guten Abend";
  return "Gute Nacht";
}

export function Greeting({ name, timeZone }: { name: string; timeZone: string }) {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Uhrzeit nur clientseitig (Hydration)
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const hour = now
    ? Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone }).formatToParts(now).find((p) => p.type === "hour")?.value ?? 12)
    : 12;
  return (
    <div>
      <p className="text-[13px] text-muted num" suppressHydrationWarning>
        {now ? now.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone }) + " · " + now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit", timeZone }) : "\u00a0"}
      </p>
      <h1 className="mt-0.5 text-[24px] font-semibold tracking-tight lg:text-[28px]">
        {now ? greet(hour) : "Hallo"}{name ? `, ${name}` : ""}
      </h1>
    </div>
  );
}
