import Link from "next/link";
import { Suspense } from "react";
import { Download, Search, Receipt } from "lucide-react";
import { getAppContext, sharedOrMine } from "@/lib/server/context";
import { todayIn, formatDate } from "@/lib/dates";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Amount } from "@/components/finance/amount";
import { TransactionLauncher } from "@/components/finance/transaction-dialog";
import { TxButtons, EditTxButton } from "../tx-buttons";
import { TxRowActions, CsvImport } from "./client";

export const metadata = { title: "Buchungen" };

export default async function TransactionsPage({ searchParams }: PageProps<"/finanzen/buchungen">) {
  const sp = await searchParams;
  const s = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const ctx = await getAppContext();
  const fam = ctx.scope === "family" ? ctx.householdId : null;
  // Gemeinsame Konten + eigene private (🔒); privat liefert RLS nur der Besitzerin
  let accQ = ctx.supabase.from("accounts").select("id,name,household_id").eq("archived", false);
  accQ = fam ? accQ.or(sharedOrMine(fam)) : accQ.is("household_id", null);
  const [{ data: accRows = [] }, { data: categories = [] }] = await Promise.all([
    accQ.order("household_id", { nullsFirst: false }).order("name"),
    ctx.supabase.from("transaction_categories").select("id,name,kind,parent_id").order("name"),
  ]);
  const accounts = (accRows ?? []).map((a) => ({ id: a.id, name: fam && !a.household_id ? `🔒 ${a.name}` : a.name }));
  const ids = accounts.map((a) => a.id);
  const limit = Math.min(1000, Math.max(50, Number(s("n")) || 100));
  let q = ctx.supabase.from("transactions")
    .select("id,account_id,kind,status,amount_cents,booked_on,description,counterparty,category_id,note,transfer_group_id,source", { count: "exact" })
    .in("account_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  if (s("konto")) q = q.eq("account_id", s("konto"));
  if (s("kategorie")) q = q.eq("category_id", s("kategorie"));
  if (s("art")) q = q.eq("kind", s("art") as "income");
  if (s("von")) q = q.gte("booked_on", s("von"));
  if (s("bis")) q = q.lte("booked_on", s("bis"));
  if (s("q")) {
    const term = s("q").replace(/[%,()"\\*]/g, " ").trim().slice(0, 60);
    if (term) q = q.or(`description.ilike.%${term}%,counterparty.ilike.%${term}%,note.ilike.%${term}%`);
  }
  const { data: txs = [], count } = await q.order("booked_on", { ascending: false }).order("created_at", { ascending: false }).limit(limit);
  const accName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const catName = new Map((categories ?? []).map((c) => [c.id, c.name]));
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][]);
  const total = (txs ?? []).filter((t) => t.kind !== "transfer").reduce((a, t) => a + t.amount_cents, 0);

  return (
    <Suspense>
      <TransactionLauncher accounts={accounts ?? []} categories={categories ?? []} today={todayIn(ctx.settings.timezone)}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <TxButtons />
          <div className="flex gap-2">
            <CsvImport accounts={accounts ?? []} />
            <Button variant="outline" size="sm" asChild><a href={`/finanzen/export?${qs.toString()}`}><Download /> CSV-Export</a></Button>
          </div>
        </div>
        <Card className="mb-4 p-3">
          <form className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6" role="search">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input name="q" defaultValue={s("q")} placeholder="Suchen…" className="pl-9" aria-label="Buchungen durchsuchen" />
            </div>
            <Select name="konto" defaultValue={s("konto")} aria-label="Konto"><option value="">Alle Konten</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select>
            <Select name="art" defaultValue={s("art")} aria-label="Art"><option value="">Alle Arten</option><option value="expense">Ausgaben</option><option value="income">Einnahmen</option><option value="transfer">Umbuchungen</option><option value="refund">Erstattungen</option></Select>
            <Select name="kategorie" defaultValue={s("kategorie")} aria-label="Kategorie"><option value="">Alle Kategorien</option>{(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
            <div className="flex gap-2">
              <Input type="date" name="von" defaultValue={s("von")} aria-label="Von" />
              <Button type="submit" variant="secondary">Filtern</Button>
            </div>
          </form>
        </Card>
        <Card className="overflow-hidden">
          {!txs?.length ? (
            <EmptyState icon={Receipt} title="Keine Buchungen gefunden" text="Erfasse eine Buchung oder importiere eine CSV-Datei deiner Bank." />
          ) : (
            <>
              <div className="flex justify-between border-b border-line px-5 py-3 text-[13px] text-muted">
                <span className="num">{count} Buchungen</span>
                <span>Summe (ohne Umbuchungen): <Amount cents={total} /></span>
              </div>
              <ul className="divide-y divide-line/70">
                {txs.map((t) => (
                  <li key={t.id} className="flex items-center gap-2 pr-2">
                    <EditTxButton className="flex min-w-0 flex-1 items-center gap-3 px-5 py-3 text-left hover:bg-field/50"
                      tx={{ id: t.id, kind: t.kind, amount_cents: t.amount_cents, account_id: t.account_id, booked_on: t.booked_on, description: t.description, counterparty: t.counterparty, category_id: t.category_id, note: t.note, status: t.status }}>
                      <span className="w-20 shrink-0 text-[12px] text-muted num">{formatDate(t.booked_on)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-medium">{t.description || t.counterparty || (t.kind === "transfer" ? "Umbuchung" : "Buchung")}</span>
                        <span className="block truncate text-[12px] text-muted">{accName.get(t.account_id)}{t.category_id && ` · ${catName.get(t.category_id)}`}{t.status === "pending" && " · vorgemerkt"}{t.source !== "manual" && ` · ${t.source === "csv" ? "Import" : t.source === "shopping" ? "Einkauf" : t.source}`}</span>
                      </span>
                      <Amount cents={t.amount_cents} kind={t.kind} />
                    </EditTxButton>
                    <TxRowActions id={t.id} status={t.status} />
                  </li>
                ))}
              </ul>
              {(count ?? 0) > limit && (
                <div className="border-t border-line p-3 text-center">
                  <Link href={`?${new URLSearchParams({ ...Object.fromEntries(qs), n: String(limit + 100) })}`} className="text-[13px] font-medium text-primary">Weitere laden</Link>
                </div>
              )}
            </>
          )}
        </Card>
      </TransactionLauncher>
    </Suspense>
  );
}
