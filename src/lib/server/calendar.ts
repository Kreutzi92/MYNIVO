import "server-only";
import { dataParams, type AppContext } from "./context";
import { fetchCalendar } from "@/lib/data/calendar";

export type { CalEvent, BusySlot } from "@/lib/data/calendar";
export const loadCalendar = (ctx: AppContext, from: Date, to: Date, opts: { includeMine?: boolean } = {}) => fetchCalendar(ctx.supabase, dataParams(ctx), from, to, opts);
