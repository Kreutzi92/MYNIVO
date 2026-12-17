import "server-only";
import { dataParams, type AppContext } from "./context";
import { fetchDashboardData, fetchLayout } from "@/lib/data/dashboard";

export type { DashboardData, LayoutWidget } from "@/lib/data/dashboard";
export const loadLayout = (ctx: AppContext) => fetchLayout(ctx.supabase, dataParams(ctx));
export const loadDashboardData = (ctx: AppContext, types: string[]) => fetchDashboardData(ctx.supabase, dataParams(ctx), types);
