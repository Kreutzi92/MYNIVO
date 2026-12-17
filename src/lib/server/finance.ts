import "server-only";
import { cache } from "react";
import { dataParams, type AppContext } from "./context";
import { fetchFinance } from "@/lib/data/finance";

export { expectedTotals, type FinanceData } from "@/lib/data/finance";

/** Server-Variante (pro Anfrage einmal) – die Logik liegt in lib/data/finance. */
export const loadFinance = cache(async (ctx: AppContext, opts: { horizonDays?: number } = {}) => fetchFinance(ctx.supabase, dataParams(ctx), opts));
