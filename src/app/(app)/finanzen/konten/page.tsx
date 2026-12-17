import { getAppContext } from "@/lib/server/context";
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
  let q = ctx.supabase.from("account_balances").select("*");
  q = fam ? q.eq("household_id", fam) : q.is("household_id", null);
  const { data: rows } = await q.order("archived").order("name");
  const { data: accs } = await (fam ? ctx.supabase.from("accounts").select("*").eq("household_id", fam) : ctx.supabase.from("accounts").select("*").is("household_id", null));
  const byId = new Map((accs ?? []).map((a) => [a.id, a]));
  const today = todayIn(ctx.settings.timezone);
  return (
    <div>
      <div className="mb-4 flex justify-end"><AccountDialog scope={ctx.scope} today={today} /></div>
      {!rows?.length ? (
        <Card><EmptyState icon={Landmark} title="Noch keine Konten" text="Girokonto, Bargeld, Kreditkarte, PayPal – alles an einem Ort." /></Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((r) => {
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
      )}
    </div>
  );
}
