import { getAppContext } from "@/lib/server/context";
import { loadFinance } from "@/lib/server/finance";
import { ForecastView } from "./client";

export const metadata = { title: "Prognose" };

const HORIZONS = [7, 30, 90, 180, 365];

export default async function ForecastPage({ searchParams }: PageProps<"/finanzen/prognose">) {
  const sp = await searchParams;
  const raw = Number(sp.tage);
  const days = HORIZONS.includes(raw) ? raw : 90;
  const ctx = await getAppContext();
  const f = await loadFinance(ctx, { horizonDays: days });
  return (
    <ForecastView
      days={days}
      horizons={HORIZONS}
      today={f.today}
      startCents={f.liquid_cents}
      points={f.forecast.points}
      events={f.forecast.events}
    />
  );
}
