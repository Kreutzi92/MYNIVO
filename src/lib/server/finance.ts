import "server-only";
import { cache } from "react";
import { dataParams, type AppContext } from "./context";
import { fetchFinance, mergeFinance } from "@/lib/data/finance";

export { expectedTotals, type FinanceData, type MergedFinance } from "@/lib/data/finance";

/** Server-Variante (pro Anfrage einmal) – die Logik liegt in lib/data/finance. Nur der aktuelle (gemeinsame) Bereich. */
export const loadFinance = cache(async (ctx: AppContext, opts: { horizonDays?: number } = {}) => fetchFinance(ctx.supabase, dataParams(ctx), opts));

/** Nur die eigenen privaten Finanzen (im gemeinsamen Bereich zusätzlich angezeigt, Summen getrennt). */
export const loadPrivateFinance = cache(async (ctx: AppContext) =>
  ctx.scope === "family" ? fetchFinance(ctx.supabase, { ...dataParams(ctx), scope: "me" }) : null);

/** Gemeinsame Kennzahlen + Listen mit eigenen privaten Einträgen. */
export const loadFinanceMerged = cache(async (ctx: AppContext) => {
  const [shared, priv] = await Promise.all([loadFinance(ctx), loadPrivateFinance(ctx)]);
  return mergeFinance(shared, priv);
});
