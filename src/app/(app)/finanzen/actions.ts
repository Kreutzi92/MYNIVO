"use server";
import { noticeLabel } from "@/lib/finance/contracts";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAppContext, ownership, type AppContext } from "@/lib/server/context";
import { dbError, formToObject, parseForm, type ActionResult } from "@/lib/server/actions";
import { zBool, zDate, zDateOptional, zMoney, zMoneyOptional, zOptText, zText, zUuid } from "@/lib/validation";
import { periodRange, todayIn } from "@/lib/dates";
import { budgetLevel, spentInCategory } from "@/lib/finance/engine";
import { parseMoney } from "@/lib/money";

const done = (message?: string): ActionResult => {
  revalidatePath("/", "layout");
  return { ok: true, message };
};

const ACCOUNT_TYPES = ["checking", "savings", "call_money", "cash", "credit_card", "paypal", "custom"] as const;
const vis = z.enum(["household", "members", "private"]).optional();

// ---------------------------------------------------------------------------
// Konten
// ---------------------------------------------------------------------------
const accountSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  name: zText(80, "Name"),
  type: z.enum(ACCOUNT_TYPES),
  opening_balance: zMoney,
  // Dispo bzw. Kreditrahmen – Betrag, bis zu dem das Konto ins Minus gehen darf (0 = keiner)
  credit_limit: zMoneyOptional.refine((v) => v === null || v >= 0, "Der Dispo ist ein positiver Betrag, z. B. 2.000"),
  opening_date: zDate,
  is_liquid: zBool,
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6366F1"),
  visibility: vis,
});

export async function saveAccount(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(accountSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  if (ctx.scope === "family" && ctx.level < 3 && p.data.visibility !== "private") return { ok: false, error: "Nur Erwachsene können Haushaltskonten anlegen." };
  const row = {
    name: p.data.name, type: p.data.type, opening_balance_cents: p.data.opening_balance, opening_date: p.data.opening_date,
    is_liquid: p.data.is_liquid, color: p.data.color,
    credit_limit_cents: ["checking", "credit_card", "custom"].includes(p.data.type) && p.data.credit_limit ? p.data.credit_limit : null,
  };
  const { error } = p.data.id
    ? await ctx.supabase.from("accounts").update(row).eq("id", p.data.id)
    : await ctx.supabase.from("accounts").insert({ ...row, ...ownership(ctx, p.data.visibility) });
  return error ? dbError(error) : done(p.data.id ? "Konto gespeichert." : "Konto angelegt.");
}

export async function archiveAccount(id: string, archived: boolean): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("accounts").update({ archived }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(archived ? "Konto archiviert." : "Konto wiederhergestellt.");
}

export async function deleteAccount(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("accounts").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Konto gelöscht.");
}

// ---------------------------------------------------------------------------
// Buchungen
// ---------------------------------------------------------------------------
const txSchema = z.object({
  id: zUuid.optional(),
  kind: z.enum(["expense", "income", "transfer", "refund"]),
  amount: z.number().int().positive("Betrag muss größer als 0 sein.").max(100_000_000_00),
  account_id: zUuid,
  to_account_id: zUuid.optional(),
  booked_on: zDate,
  status: z.enum(["posted", "pending"]).default("posted"),
  description: z.string().trim().max(200).default(""),
  counterparty: z.string().trim().max(120).optional(),
  category_id: zUuid.optional().nullable(),
  note: z.string().trim().max(2000).optional(),
  recurring_id: zUuid.optional().nullable(),
  recurring_due_date: zDate.optional().nullable(),
  related_transaction_id: zUuid.optional().nullable(),
  idempotency_key: z.string().min(8).max(100).optional(),
}).superRefine((d, c) => {
  if (d.kind === "transfer" && !d.to_account_id) c.addIssue({ code: "custom", path: ["to_account_id"], message: "Zielkonto wählen." });
  if (d.kind === "transfer" && d.to_account_id === d.account_id) c.addIssue({ code: "custom", path: ["to_account_id"], message: "Zielkonto muss abweichen." });
});

export type TxInput = z.input<typeof txSchema>;

/** Prüft Budgets nach einer Ausgabe und erzeugt Warnungen bei 75/90/100 % (einmalig je Periode). */
async function checkBudgets(ctx: AppContext, categoryId: string | null | undefined, accountId: string) {
  // Budgets des Bereichs, zu dem das gebuchte Konto gehört (gemeinsam oder privat)
  const { data: acc } = await ctx.supabase.from("accounts").select("household_id").eq("id", accountId).maybeSingle();
  const fam = acc?.household_id ?? null;
  let q = ctx.supabase.from("budgets").select("*");
  q = fam ? q.eq("household_id", fam) : q.is("household_id", null);
  // Budgets der Kategorie (inkl. Oberkategorie) und Gesamtbudgets ohne Kategorie
  const { data: parent } = categoryId ? await ctx.supabase.from("transaction_categories").select("parent_id").eq("id", categoryId).single() : { data: null };
  const ids = [categoryId, parent?.parent_id].filter(Boolean).map((id) => zUuid.parse(id));
  const { data: budgets } = await (ids.length ? q.or(`category_id.in.(${ids.join(",")}),category_id.is.null`) : q.is("category_id", null));
  if (!budgets?.length) return;
  const { data: cats } = await ctx.supabase.from("transaction_categories").select("id,parent_id");
  const today = todayIn(ctx.settings.timezone);
  let accQ = ctx.supabase.from("accounts").select("id");
  accQ = fam ? accQ.eq("household_id", fam) : accQ.is("household_id", null);
  const { data: accounts } = await accQ;
  const accountIds = (accounts ?? []).map((a) => a.id);
  if (!accountIds.length) return;
  for (const b of budgets) {
    const range = periodRange(b.period, today, { weekStart: ctx.settings.week_start, monthStartDay: ctx.settings.finance_month_start_day, start: b.start_date, end: b.end_date });
    const { data: txs } = await ctx.supabase.from("transactions").select("amount_cents,kind,status,booked_on,category_id")
      .in("account_id", accountIds).gte("booked_on", range.start).lte("booked_on", range.end);
    const catIds = b.category_id ? new Set([b.category_id, ...(cats ?? []).filter((c) => c.parent_id === b.category_id).map((c) => c.id)]) : null;
    const spent = spentInCategory((txs ?? []) as never[], catIds, range.start, range.end);
    const level = budgetLevel(spent, b.amount_cents);
    const pct = level === "over" ? 100 : level === "warn90" ? 90 : level === "warn75" ? 75 : 0;
    if (pct) await ctx.supabase.rpc("notify_budget_level", { p_budget: b.id, p_level: pct, p_period_key: range.start, p_spent_cents: spent });
  }
}

export async function saveTransaction(input: TxInput): Promise<ActionResult> {
  const p = txSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Ungültige Eingabe" };
  const d = p.data;
  const ctx = await getAppContext();
  if (d.kind === "transfer" && !d.id) {
    const { error } = await ctx.supabase.rpc("create_transfer", {
      p_from: d.account_id, p_to: d.to_account_id!, p_amount_cents: d.amount, p_booked_on: d.booked_on,
      p_description: d.description || "Umbuchung", p_idempotency_key: d.idempotency_key,
    });
    return error ? dbError(error) : done("Umbuchung gespeichert.");
  }
  const signed = d.kind === "expense" ? -d.amount : d.kind === "transfer" ? undefined : d.amount;
  const row = {
    kind: d.kind, account_id: d.account_id, booked_on: d.booked_on, status: d.status,
    description: d.description, counterparty: d.counterparty || null, category_id: d.kind === "transfer" ? null : d.category_id ?? null,
    note: d.note || null, recurring_id: d.recurring_id ?? null, recurring_due_date: d.recurring_id ? d.recurring_due_date ?? d.booked_on : null,
    related_transaction_id: d.related_transaction_id ?? null,
  };
  if (d.id) {
    const update = signed === undefined ? row : { ...row, amount_cents: signed };
    const { error } = await ctx.supabase.from("transactions").update(update).eq("id", d.id);
    if (error) return dbError(error);
  } else {
    const { error } = await ctx.supabase.from("transactions").insert({
      ...row, amount_cents: signed!, owner_id: ctx.user.id, idempotency_key: d.idempotency_key ?? null,
    });
    // Doppelte Übermittlung (gleicher Schlüssel) ist kein Fehler – Buchung existiert bereits genau einmal.
    if (error && error.code !== "23505") return dbError(error);
  }
  if (d.kind === "expense") await checkBudgets(ctx, d.category_id, d.account_id);
  return done(d.id ? "Buchung aktualisiert." : d.kind === "income" ? "Einnahme erfasst." : "Ausgabe erfasst.");
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { data: tx } = await ctx.supabase.from("transactions").select("transfer_group_id").eq("id", zUuid.parse(id)).single();
  const q = ctx.supabase.from("transactions").delete();
  // Umbuchungen immer vollständig (beide Seiten) löschen
  const { error } = tx?.transfer_group_id ? await q.eq("transfer_group_id", tx.transfer_group_id) : await q.eq("id", id);
  return error ? dbError(error) : done("Buchung gelöscht.");
}

export async function setTransactionStatus(id: string, status: "pending" | "posted"): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("transactions").update({ status }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done(status === "posted" ? "Als gebucht markiert." : "Als vorgemerkt markiert.");
}

// CSV-Import: Spalten Datum;Betrag;Beschreibung;Empfänger;Kategorie (deutsches Bankformat und ISO)
export async function importCsv(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const accountId = zUuid.safeParse(fd.get("account_id"));
  const file = fd.get("file");
  if (!accountId.success) return { ok: false, error: "Bitte wähle ein Konto." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Bitte wähle eine CSV-Datei." };
  if (file.size > 2 * 1024 * 1024) return { ok: false, error: "Die Datei ist zu groß (max. 2 MB)." };
  const text = (await file.text()).replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { ok: false, error: "Die Datei enthält keine Buchungen." };
  const sep = (lines[0].match(/;/g)?.length ?? 0) >= (lines[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const split = (l: string) => {
    const out: string[] = [];
    let cur = "", q = false;
    for (const ch of l) {
      if (ch === '"') q = !q;
      else if (ch === sep && !q) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out.map((s) => s.trim());
  };
  const header = split(lines[0]).map((h) => h.toLowerCase());
  const col = (...names: string[]) => header.findIndex((h) => names.some((n) => h.includes(n)));
  const iDate = col("buchungstag", "datum", "date", "valuta");
  const iAmount = col("betrag", "amount", "umsatz");
  const iDesc = col("verwendungszweck", "beschreibung", "description", "buchungstext");
  const iParty = col("empfänger", "auftraggeber", "beguenstigter", "begünstigter", "name", "payee");
  if (iDate < 0 || iAmount < 0) return { ok: false, error: "Spalten „Datum“ und „Betrag“ wurden nicht gefunden." };

  const ctx = await getAppContext();
  const { data: cats } = await ctx.supabase.from("transaction_categories").select("id,slug,kind").eq("is_system", true);
  const other = (k: "income" | "expense") => cats?.find((c) => c.slug === (k === "income" ? "other_income" : "other_expense"))?.id ?? null;
  const rows = [];
  let skipped = 0;
  for (const line of lines.slice(1, 5001)) {
    const c = split(line);
    const rawDate = c[iDate] ?? "";
    const m = rawDate.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/) ?? null;
    const date = m ? `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : /^\d{4}-\d{2}-\d{2}/.test(rawDate) ? rawDate.slice(0, 10) : null;
    const amount = parseMoney(c[iAmount] ?? "");
    if (!date || amount === null || amount === 0) { skipped++; continue; }
    const kind = amount > 0 ? "income" : "expense";
    const description = (iDesc >= 0 ? c[iDesc] : "").slice(0, 200);
    const counterparty = iParty >= 0 ? (c[iParty] || null)?.slice(0, 120) ?? null : null;
    // Idempotent: gleiche Zeile wird bei erneutem Import nicht doppelt gebucht
    const key = `csv:${accountId.data.slice(0, 8)}:${date}:${amount}:${Buffer.from(description + (counterparty ?? "")).toString("base64").slice(0, 60)}`;
    rows.push({ owner_id: ctx.user.id, account_id: accountId.data, kind, amount_cents: amount, booked_on: date, description, counterparty, category_id: other(kind), source: "csv", idempotency_key: key.slice(0, 100) } as const);
  }
  if (!rows.length) return { ok: false, error: "Keine gültigen Zeilen gefunden." };
  const { data, error } = await ctx.supabase.from("transactions")
    .upsert(rows, { onConflict: "owner_id,idempotency_key", ignoreDuplicates: true }).select("id");
  if (error) return dbError(error);
  const imported = data?.length ?? 0;
  return done(`${imported} Buchungen importiert${rows.length - imported ? `, ${rows.length - imported} Duplikate übersprungen` : ""}${skipped ? `, ${skipped} ungültige Zeilen` : ""}.`);
}

// ---------------------------------------------------------------------------
// Fixkosten / wiederkehrende Buchungen
// ---------------------------------------------------------------------------
const OBLIGATIONS = ["rent", "electricity", "gas", "internet", "mobile", "insurance", "vehicle", "streaming", "membership", "loan", "subscription", "salary", "child_benefit", "custom"] as const;
const recurringSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  name: zText(80, "Bezeichnung"),
  kind: z.enum(["expense", "income"]),
  amount: zMoney.pipe(z.number().positive("Betrag muss größer als 0 sein.")),
  account_id: zUuid,
  category_id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  obligation_type: z.enum(OBLIGATIONS),
  frequency: z.enum(["weekly", "monthly", "quarterly", "half_yearly", "yearly"]),
  interval_count: z.coerce.number().int().min(1).max(24).default(1),
  start_date: zDate,
  end_date: zDateOptional,
  is_certain: zBool,
  notice_months: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(0).max(36)]).optional(),
  contract_end: zDateOptional,
  vehicle_id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  note: zOptText(1000),
});

export async function saveRecurring(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(recurringSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, amount, kind, notice_months, ...rest } = p.data;
  const months = notice_months ?? null;
  const row = {
    ...rest, kind, amount_cents: kind === "expense" ? -amount : amount, category_id: rest.category_id ?? null,
    vehicle_id: rest.vehicle_id ?? null,
    // Frist als Zahl (für Stichtag & Erinnerung) und lesbar für ältere Ansichten
    notice_months: months, notice_period: noticeLabel(months),
  };
  const { error } = id
    ? await ctx.supabase.from("recurring_transactions").update(row).eq("id", id)
    : await ctx.supabase.from("recurring_transactions").insert({ ...row, owner_id: ctx.user.id });
  if (error) return dbError(error);
  if (row.vehicle_id) revalidatePath(`/fahrzeuge/${row.vehicle_id}`);
  return done("Fixkosten gespeichert.");
}

export async function deleteRecurring(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("recurring_transactions").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Gelöscht.");
}

/** Fälligkeit bezahlen (voll oder teilweise). Idempotent pro Fälligkeit + Betrag + Schlüssel. */
export async function payObligation(input: { recurring_id: string; due_date: string; amount_cents: number; booked_on: string; idempotency_key: string }): Promise<ActionResult> {
  const p = z.object({ recurring_id: zUuid, due_date: zDate, amount_cents: z.number().int().positive(), booked_on: zDate, idempotency_key: z.string().min(8).max(90) }).safeParse(input);
  if (!p.success) return { ok: false, error: "Ungültige Eingabe" };
  const ctx = await getAppContext();
  const { data: r, error: e1 } = await ctx.supabase.from("recurring_transactions").select("*").eq("id", p.data.recurring_id).single();
  if (e1 || !r) return dbError(e1);
  return saveTransaction({
    kind: r.kind === "income" ? "income" : "expense",
    amount: p.data.amount_cents,
    account_id: r.account_id,
    booked_on: p.data.booked_on,
    description: r.name,
    category_id: r.category_id,
    recurring_id: r.id,
    recurring_due_date: p.data.due_date,
    idempotency_key: `obl:${p.data.idempotency_key}`,
  });
}

// ---------------------------------------------------------------------------
// Budgets
// ---------------------------------------------------------------------------
const budgetSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  name: zText(80, "Name"),
  category_id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  period: z.enum(["weekly", "monthly", "yearly", "custom"]),
  start_date: zDateOptional,
  end_date: zDateOptional,
  amount: zMoney.pipe(z.number().positive("Betrag muss größer als 0 sein.")),
  reserve_in_free_money: zBool,
  visibility: vis,
}).refine((d) => d.period !== "custom" || (d.start_date && d.end_date && d.end_date >= d.start_date), { path: ["end_date"], message: "Zeitraum ungültig." });

export async function saveBudget(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(budgetSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, amount, visibility, ...rest } = p.data;
  const row = { ...rest, amount_cents: amount, category_id: rest.category_id ?? null, start_date: rest.period === "custom" ? rest.start_date : null, end_date: rest.period === "custom" ? rest.end_date : null };
  const { error } = id
    ? await ctx.supabase.from("budgets").update(row).eq("id", id)
    : await ctx.supabase.from("budgets").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Budget gespeichert.");
}

export async function deleteBudget(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("budgets").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Budget gelöscht.");
}

// ---------------------------------------------------------------------------
// Erwartete Einnahmen
// ---------------------------------------------------------------------------
const EI_STATUS = ["planned", "applied", "processing", "confirmed", "partially_received", "received", "rejected", "overdue"] as const;
const expectedSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  title: zText(120, "Bezeichnung"),
  income_type: z.enum(["salary", "child_benefit", "child_supplement", "tax_refund", "repayment", "receivable", "other"]),
  amount: zMoney.pipe(z.number().positive()),
  expected_on: zDate,
  status: z.enum(EI_STATUS),
  note: zOptText(1000),
});

export async function saveExpected(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(expectedSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, amount, ...rest } = p.data;
  // Status "Eingegangen" nur über die Verbuchung – sonst würde Geld ohne Buchung als eingegangen gelten
  if (rest.status === "received" || rest.status === "partially_received") {
    return { ok: false, error: "Bitte verbuche den Eingang über „Eingang verbuchen“." , fieldErrors: { status: ["Eingang über „Eingang verbuchen“ erfassen."] } };
  }
  const row = { ...rest, amount_cents: amount };
  const { error } = id
    ? await ctx.supabase.from("expected_income").update(row).eq("id", id)
    : await ctx.supabase.from("expected_income").insert({ ...row, ...ownership(ctx) });
  return error ? dbError(error) : done("Gespeichert.");
}

export async function receiveExpected(input: { id: string; amount: string; account_id: string; booked_on: string; key: string }): Promise<ActionResult> {
  const amount = parseMoney(input.amount);
  if (!amount || amount <= 0) return { ok: false, error: "Ungültiger Betrag" };
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.rpc("receive_expected_income", {
    p_id: zUuid.parse(input.id), p_amount_cents: amount, p_account: zUuid.parse(input.account_id),
    p_booked_on: zDate.parse(input.booked_on), p_idempotency_key: `ei:${input.key}`.slice(0, 100),
  });
  return error ? dbError(error) : done("Eingang verbucht.");
}

export async function deleteExpected(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("expected_income").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Gelöscht.");
}

// ---------------------------------------------------------------------------
// Schulden
// ---------------------------------------------------------------------------
const debtSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  creditor: zText(120, "Gläubiger"),
  original: zMoney.pipe(z.number().positive()),
  interest_rate: z.string().trim().default("0").transform((v) => Number(v.replace(",", "."))).pipe(z.number().min(0).max(100)),
  monthly_rate: zMoneyOptional,
  start_date: zDate,
  next_due_date: zDateOptional,
  note: zOptText(1000),
});

export async function saveDebt(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(debtSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, original, monthly_rate, ...rest } = p.data;
  const row = { ...rest, original_cents: original, monthly_rate_cents: monthly_rate ?? 0 };
  const { error } = id
    ? await ctx.supabase.from("debts").update(row).eq("id", id)
    : await ctx.supabase.from("debts").insert({ ...row, ...ownership(ctx) });
  return error ? dbError(error) : done("Schuld gespeichert.");
}

export async function addDebtPayment(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    debt_id: zUuid, principal: zMoney.pipe(z.number().min(0)), interest: zMoneyOptional, paid_on: zDate, is_special: zBool,
    account_id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const total = p.data.principal + (p.data.interest ?? 0);
  if (total <= 0) return { ok: false, error: "Betrag muss größer als 0 sein." };
  let txId: string | null = null;
  if (p.data.account_id) {
    const { data: debt } = await ctx.supabase.from("debts").select("creditor").eq("id", p.data.debt_id).single();
    const { data: cat } = await ctx.supabase.from("transaction_categories").select("id").eq("slug", "debt").single();
    const { data, error } = await ctx.supabase.from("transactions").insert({
      owner_id: ctx.user.id, account_id: p.data.account_id, kind: "expense", amount_cents: -total, booked_on: p.data.paid_on,
      description: `${p.data.is_special ? "Sondertilgung" : "Rate"} ${debt?.creditor ?? ""}`.trim(), category_id: cat?.id ?? null, source: "debt",
    }).select("id").single();
    if (error) return dbError(error);
    txId = data.id;
  }
  const { error } = await ctx.supabase.from("debt_payments").insert({
    debt_id: p.data.debt_id, owner_id: ctx.user.id, principal_cents: p.data.principal, interest_cents: p.data.interest ?? 0,
    paid_on: p.data.paid_on, is_special: p.data.is_special, transaction_id: txId,
  });
  return error ? dbError(error) : done("Zahlung erfasst.");
}

export async function closeDebt(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("debts").update({ closed_at: new Date().toISOString() }).eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Als getilgt markiert.");
}

// ---------------------------------------------------------------------------
// Sparziele
// ---------------------------------------------------------------------------
const savingsSchema = z.object({
  id: zUuid.optional().or(z.literal("").transform(() => undefined)),
  name: zText(80, "Name"),
  target: zMoney.pipe(z.number().positive()),
  saved: zMoneyOptional,
  reserved: zMoneyOptional,
  target_date: zDateOptional,
  visibility: vis,
});

export async function saveSavingsGoal(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(savingsSchema, formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  const { id, target, saved, reserved, visibility, ...rest } = p.data;
  const row = { ...rest, target_cents: target, saved_cents: Math.max(0, saved ?? 0), reserved_cents: Math.max(0, reserved ?? 0) };
  const { error } = id
    ? await ctx.supabase.from("savings_goals").update(row).eq("id", id)
    : await ctx.supabase.from("savings_goals").insert({ ...row, ...ownership(ctx, visibility) });
  return error ? dbError(error) : done("Sparziel gespeichert.");
}

export async function deleteSavingsGoal(id: string): Promise<ActionResult> {
  const ctx = await getAppContext();
  const { error } = await ctx.supabase.from("savings_goals").delete().eq("id", zUuid.parse(id));
  return error ? dbError(error) : done("Gelöscht.");
}

// ---------------------------------------------------------------------------
// Haushaltsaufteilung: eigener Anteil, ohne Einkommen offenzulegen
// ---------------------------------------------------------------------------
export async function saveMySplit(_: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const p = parseForm(z.object({
    split_percent: z.string().trim().optional().transform((v) => (v ? Number(v.replace(",", ".")) : null)).pipe(z.number().min(0).max(100).nullable()),
    fixed_contribution: zMoneyOptional,
  }), formToObject(fd));
  if (!p.ok) return p;
  const ctx = await getAppContext();
  if (!ctx.householdId) return { ok: false, error: "Kein Haushalt aktiv." };
  const { error } = await ctx.supabase.from("household_members")
    .update({ split_percent: p.data.split_percent, fixed_contribution_cents: p.data.fixed_contribution })
    .eq("household_id", ctx.householdId).eq("user_id", ctx.user.id);
  return error ? dbError(error) : done("Dein Anteil wurde gespeichert.");
}

export async function setFinanceModel(model: string): Promise<ActionResult> {
  const m = z.enum(["shared_pool", "separate", "split_50_50", "income_based", "custom_percent", "fixed_contribution", "per_bill"]).safeParse(model);
  if (!m.success) return { ok: false, error: "Ungültiges Modell" };
  const ctx = await getAppContext();
  if (!ctx.householdId || ctx.level < 4) return { ok: false, error: "Nur Administratoren können das Modell ändern." };
  const { error } = await ctx.supabase.from("households").update({ finance_model: m.data }).eq("id", ctx.householdId);
  return error ? dbError(error) : done("Modell gespeichert.");
}

export async function saveSplits(transactionId: string, shares: { user_id: string; share_cents: number }[]): Promise<ActionResult> {
  const ctx = await getAppContext();
  const id = zUuid.parse(transactionId);
  const parsed = z.array(z.object({ user_id: zUuid, share_cents: z.number().int().min(0) })).max(20).safeParse(shares);
  if (!parsed.success) return { ok: false, error: "Ungültige Aufteilung" };
  await ctx.supabase.from("expense_splits").delete().eq("transaction_id", id);
  if (parsed.data.length) {
    const { error } = await ctx.supabase.from("expense_splits").insert(parsed.data.map((s) => ({ ...s, transaction_id: id })));
    if (error) return dbError(error);
  }
  return done("Aufteilung gespeichert.");
}
