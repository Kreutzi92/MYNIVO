"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zDateOptional, zOptText, zText, zUuid } from "@/lib/validation";
import { zonedToUtc } from "@/lib/tz";
import { expand } from "@/lib/calendar/recurrence";

const done = (message?: string): ActionResult => {
  revalidatePath("/aufgaben", "layout");
  revalidatePath("/uebersicht");
  return { ok: true, message };
};
const optUuid = zUuid.optional().or(z.literal("").transform(() => undefined));

const taskSchema = z.object({
  id: optUuid,
  title: zText(200, "Titel"),
  description: zOptText(4000),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  due_date: zDateOptional,
  due_time: z.string().regex(/^\d{2}:\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  assignee_id: optUuid,
  repeat: z.enum(["none", "DAILY", "WEEKLY", "MONTHLY", "YEARLY"]).default("none"),
  project: zOptText(80),
  visibility: z.enum(["household", "members", "private"]).optional(),
});

export async function saveTask(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(taskSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, due_date, due_time, repeat, visibility, assignee_id, ...rest } = p.data;
  const due_at = due_date ? zonedToUtc(due_date, due_time ?? "23:59", ctx.settings.timezone).toISOString() : null;
  const row = {
    ...rest, description: rest.description ?? null, project: rest.project ?? null, due_at,
    rrule: repeat === "none" ? null : `FREQ=${repeat}`,
  };
  if (id) {
    const { error } = await ctx.supabase.from("tasks").update({ ...row, assignee_id: assignee_id ?? null }).eq("id", id);
    return error ? dbError(error) : done("Aufgabe gespeichert.");
  }
  const own = ownership(ctx, visibility);
  const { error } = await ctx.supabase.from("tasks").insert({ ...row, ...own, assignee_id: own.household_id ? assignee_id ?? null : null });
  return error ? dbError(error) : done("Aufgabe angelegt.");
}

/** Schnell-Erfassung: nur Titel; „!“ = hohe Priorität, „morgen“/„heute“ setzt Fälligkeit. */
export async function quickTask(title: string): Promise<ActionResult> {
  const t = z.string().trim().min(1).max(200).safeParse(title);
  if (!t.success) return { ok: false, error: "Bitte einen Titel eingeben." };
  const ctx = await getAppContext();
  let text = t.data;
  let priority: "medium" | "high" = "medium";
  if (/!$/.test(text)) { priority = "high"; text = text.replace(/!+$/, "").trim(); }
  let due: string | null = null;
  const tz = ctx.settings.timezone;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date());
  const m = text.match(/\s+(heute|morgen|übermorgen)$/i);
  if (m) {
    const add = { heute: 0, morgen: 1, übermorgen: 2 }[m[1].toLowerCase() as "heute"];
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + add);
    due = zonedToUtc(d.toISOString().slice(0, 10), "23:59", tz).toISOString();
    text = text.slice(0, m.index).trim();
  }
  const { error } = await ctx.supabase.from("tasks").insert({ ...ownership(ctx), title: text || t.data, priority, due_at: due });
  return error ? dbError(error) : done();
}

/** Erledigt/offen. Wiederkehrende Aufgaben erzeugen beim Erledigen die nächste Instanz. */
export async function setTaskStatus(id: string, status: "open" | "in_progress" | "done"): Promise<ActionResult> {
  const ctx = await getAppContext();
  const tid = zUuid.parse(id);
  const st = z.enum(["open", "in_progress", "done"]).parse(status);
  const { data: task, error } = await ctx.supabase.from("tasks").update({ status: st }).eq("id", tid).select("*").single();
  if (error) return dbError(error);
  if (st === "done" && task.rrule && task.due_at) {
    const next = expand({ id: task.id, starts_at: task.due_at, ends_at: task.due_at, all_day: false, rrule: task.rrule }, new Date(new Date(task.due_at).getTime() + 1000), new Date(new Date(task.due_at).getTime() + 400 * 86400000), 1)[0];
    if (next) {
      await ctx.supabase.from("tasks").insert({
        owner_id: ctx.user.id, household_id: task.household_id, visibility: task.visibility,
        title: task.title, description: task.description, priority: task.priority, due_at: next.start.toISOString(),
        assignee_id: task.assignee_id, rrule: task.rrule, project: task.project,
      });
    }
  }
  return done(st === "done" ? "Erledigt." : undefined);
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("tasks").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Aufgabe gelöscht.");
}

export async function addSubtask(taskId: string, title: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const t = z.string().trim().min(1).max(200).safeParse(title);
  if (!t.success) return { ok: false, error: "Bitte einen Titel eingeben." };
  const { error } = await ctx.supabase.from("subtasks").insert({ task_id: zUuid.parse(taskId), title: t.data });
  return error ? dbError(error) : done();
}

export async function toggleSubtask(id: string, isDone: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("subtasks").update({ done: isDone }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

export async function deleteSubtask(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("subtasks").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done();
}

export async function addComment(taskId: string, body: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const b = z.string().trim().min(1).max(2000).safeParse(body);
  if (!b.success) return { ok: false, error: "Kommentar ist leer." };
  const { error } = await ctx.supabase.from("task_comments").insert({ task_id: zUuid.parse(taskId), author_id: ctx.user.id, body: b.data });
  return error ? dbError(error) : done();
}

// ---------------------------------------------------------------------------
// Haushaltsplan
// ---------------------------------------------------------------------------
const choreSchema = z.object({
  id: optUuid,
  name: zText(80, "Name"),
  category: z.enum(["cleaning", "laundry", "trash", "bathroom", "kitchen", "shopping", "childcare", "custom"]),
  frequency_days: z.coerce.number().int().min(1).max(365),
  next_due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  points: z.coerce.number().int().min(0).max(100).default(1),
  rotation_member_ids: z.array(zUuid).max(20).default([]),
});

export async function saveChore(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const o = formToObject(fd) as Record<string, unknown>;
  o.rotation_member_ids = fd.getAll("rotation_member_ids");
  const p = parseForm(choreSchema, o);
  if (!p.ok) return p;
  const ctx = await getAppContext();
  if (!ctx.householdId) return { ok: false, error: "Kein Haushalt aktiv." };
  const { id, ...row } = p.data;
  const { error } = id
    ? await ctx.supabase.from("household_chores").update(row).eq("id", id)
    : await ctx.supabase.from("household_chores").insert({ ...row, household_id: ctx.householdId, created_by: ctx.user.id });
  return error ? dbError(error) : done("Haushaltsaufgabe gespeichert.");
}

export async function deleteChore(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("household_chores").update({ active: false }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Aus dem Plan entfernt.");
}

export async function rotateChoreNow(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("rotate_chore", { p_chore: zUuid.parse(id) });
  return error ? dbError(error) : done("Aufgabe erzeugt und weitergegeben.");
}
