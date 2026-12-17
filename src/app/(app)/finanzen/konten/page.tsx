import { getAppContext, sharedOrMine } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Landmark } from "lucide-react";
import { AccountDialog, AccountActions } from "./client";
import { ACCOUNT_TYPE_LABEL as TYPE_LABEL } from "@/lib/labels";

export const metadata = { title: "Konten" };

export default async function AccountsPage() {
  const ctx = await getAppContext();
  const fam = ctx.scope === "family" ? ctx.householdId : null;
  // Gemeinsame Konten + eigene private (🔒) – Summen getrennt (Variante A)
  let q = ctx.supabase.from("account_balances").select("*");
  q = fam ? q.or(sharedOrMine(fam)) : q.is("household_id", null);
  const { data: rows } = await q.order("archived").order("name");
  const { data: accs } = await (fam ? ctx.supabase.from("accounts").select("*").or(sharedOrMine(fam)) : ctx.supabase.from("accounts").select("*").is("household_id", null));
  const byId = new Map((accs ?? []).map((a) => [a.id, a]));
  const today = todayIn(ctx.settings.timezone);
  const groups = fam
    ? [
        { key: "shared", title: "Gemeinsame Konten", hint: "Sehen alle Erwachsenen im Haushalt", rows: (rows ?? []).filter((r) => r.household_id) },
        { key: "mine", title: "🔒 Deine privaten Konten", hint: "Nur für dich sichtbar – zählen nicht ins gemeinsame „frei verfügbar“", rows: (rows ?? []).filter((r) => !r.household_id) },
      ]
    : [{ key: "mine", title: "", hint: "", rows: rows ?? [] }];
  return (
    <div>
      <div className="mb-4 flex justify-end"><AccountDialog scope={ctx.scope} today={today} /></div>
      {!rows?.length ? (
        <Card><EmptyState icon={Landmark} title="Noch keine Konten" text="Girokonto, Bargeld, Kreditkarte, PayPal – alles an einem Ort." /></Card>
      ) : groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.key} className="mb-6" aria-label={g.title || "Konten"}>
          {g.title && (
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 px-1">
              <h2 className="text-[15px] font-semibold">{g.title}</h2>
              <p className="text-[12.5px] text-muted">Summe <span className="font-semibold text-fg num">{formatCents(g.rows.filter((r) => !r.archived).reduce((s, r) => s + (r.balance_cents ?? 0), 0))}</span></p>
              <p className="w-full text-[12px] text-muted">{g.hint}</p>
            </div>
          )}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {g.rows.map((r) => {
            const a = byId.get(r.account_id!)!;
            return (
              <Card key={r.account_id} className={`p-5 ${r.archived ? "opacity-60" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="size-3 rounded-full" style={{ background: a.color }} />
                    <div>
                      <p className="font-medium">{r.name}</p>
                      <p className="text-[12px] text-muted">{TYPE_LABEL[r.type!]}{!r.is_liquid && " · nicht liquide"}{r.archived && " · archiviert"}</p>
                    </div>
                  </div>
                  <AccountActions account={a} today={today} scope={ctx.scope} />
                </div>
                <p className={`mt-5 text-[26px] font-semibold tracking-tight num ${(r.balance_cents ?? 0) < 0 ? "text-danger" : ""}`}>{formatCents(r.balance_cents ?? 0)}</p>
                {(r.credit_limit_cents ?? 0) > 0 && (
                  <p className="mt-1 text-[12.5px] text-muted num">
                    Dispo {formatCents(r.credit_limit_cents ?? 0)} · noch {formatCents(Math.max(0, (r.balance_cents ?? 0) + (r.credit_limit_cents ?? 0)))} nutzbar
                  </p>
                )}
                {(r.pending_cents ?? 0) !== 0 && <Badge tone="warning" className="mt-2">{formatCents(r.pending_cents ?? 0, "EUR", { sign: true })} vorgemerkt</Badge>}
              </Card>
            );
          })}
        </div>
        </section>
      ))}
    </div>
  );
}
