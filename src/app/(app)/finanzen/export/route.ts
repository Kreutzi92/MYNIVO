import { NextResponse, type NextRequest } from "next/server";
import { getAppContext } from "@/lib/server/context";

/** Schutz vor CSV-/Formel-Injection in Tabellenkalkulationen. */
function cell(v: unknown) {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  const ctx = await getAppContext();
  const sp = req.nextUrl.searchParams;
  const fam = ctx.scope === "family" ? ctx.householdId : null;
  let accQ = ctx.supabase.from("accounts").select("id,name");
  accQ = fam ? accQ.eq("household_id", fam) : accQ.is("household_id", null);
  const { data: accounts } = await accQ;
  const ids = (accounts ?? []).map((a) => a.id);
  const accName = new Map((accounts ?? []).map((a) => [a.id, a.name]));
  const { data: cats } = await ctx.supabase.from("transaction_categories").select("id,name");
  const catName = new Map((cats ?? []).map((c) => [c.id, c.name]));
  let q = ctx.supabase.from("transactions").select("booked_on,amount_cents,kind,status,description,counterparty,category_id,account_id,note")
    .in("account_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  if (sp.get("konto")) q = q.eq("account_id", sp.get("konto")!);
  if (sp.get("von")) q = q.gte("booked_on", sp.get("von")!);
  if (sp.get("bis")) q = q.lte("booked_on", sp.get("bis")!);
  const { data } = await q.order("booked_on", { ascending: false }).limit(20000);
  const kinds: Record<string, string> = { income: "Einnahme", expense: "Ausgabe", transfer: "Umbuchung", refund: "Erstattung" };
  const lines = [["Datum", "Betrag", "Art", "Status", "Beschreibung", "Empfänger", "Kategorie", "Konto", "Notiz"].map(cell).join(";")];
  for (const t of data ?? []) {
    const [y, m, d] = t.booked_on.split("-");
    lines.push([`${d}.${m}.${y}`, (t.amount_cents / 100).toFixed(2).replace(".", ","), kinds[t.kind], t.status === "posted" ? "gebucht" : "vorgemerkt",
      t.description, t.counterparty, t.category_id ? catName.get(t.category_id) : "", accName.get(t.account_id), t.note].map(cell).join(";"));
  }
  return new NextResponse("\uFEFF" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mynivo-buchungen-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
