import Link from "next/link";
import { Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser, ROLE_LABEL } from "@/lib/server/context";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/tz";
import { AcceptForm } from "./accept-form";
import { declineInvite } from "./actions";

export const metadata = { title: "Einladung", robots: { index: false } };

export default async function InvitePage({ params }: PageProps<"/einladung/[token]">) {
  const { token } = await params;
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.rpc("preview_invitation", { p_token: token });
  const inv = data?.[0];
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-5 py-10">
      <div className="mb-8"><Logo /></div>
      <Card className="w-full max-w-[420px] p-6 text-center">
        <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-primary-soft text-primary"><Users className="size-7" /></span>
        {inv ? (
          <>
            <h1 className="text-xl font-semibold">Einladung zu „{inv.household_name}“</h1>
            <p className="mt-2 text-sm text-muted">Du trittst als <strong>{ROLE_LABEL[inv.role]}</strong> bei. Gültig bis {formatDateTime(inv.expires_at)}.</p>
            <p className="mt-2 text-sm text-muted">Ihr seht dann alles Gemeinsame zusammen. Was du als „🔒 Nur für mich“ anlegst, bleibt privat.</p>
            <AcceptForm token={token} />
            <form action={declineInvite} className="mt-3">
              <button type="submit" className="text-[13px] text-muted underline-offset-2 hover:underline">Nein danke – eigenen Haushalt gründen</button>
            </form>
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">Einladung nicht gültig</h1>
            <p className="mt-2 text-sm text-muted">Der Link ist abgelaufen, wurde widerrufen oder bereits verwendet. Bitte frag nach einer neuen Einladung.</p>
            <Button asChild variant="secondary" className="mt-5"><Link href="/uebersicht">Zur Übersicht</Link></Button>
          </>
        )}
      </Card>
    </div>
  );
}
