/** Leichte SVG-Sparkline (server-renderbar, ohne Client-JS). */
export function Sparkline({ points, secondary, min, max, height = 56 }: {
  points: { x: string; y: number | null }[]; secondary?: { x: string; y: number | null }[]; min?: number; max?: number; height?: number;
}) {
  const vals = [...points, ...(secondary ?? [])].map((p) => p.y).filter((v): v is number => v !== null);
  if (vals.length === 0) return null;
  const lo = min ?? Math.min(...vals);
  const hi = max ?? Math.max(...vals);
  const span = hi - lo || 1;
  const w = 200;
  const path = (pts: { y: number | null }[]) => {
    const step = pts.length > 1 ? w / (pts.length - 1) : 0;
    return pts.map((p, i) => (p.y === null ? null : `${i * step},${height - 4 - ((p.y - lo) / span) * (height - 8)}`))
      .filter(Boolean).map((c, i) => `${i ? "L" : "M"}${c}`).join(" ");
  };
  return (
    <svg viewBox={`0 0 ${w} ${height}`} preserveAspectRatio="none" className="h-14 w-full" aria-hidden>
      {secondary && <path d={path(secondary)} fill="none" stroke="var(--warning)" strokeWidth="1.5" strokeOpacity=".6" vectorEffect="non-scaling-stroke" />}
      <path d={path(points)} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
