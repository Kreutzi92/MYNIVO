import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/shell/page-header";

export const metadata = { title: "MYNIVO AI" };

export default function AiPage() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="MYNIVO AI" />
      <Card>
        <EmptyState icon={Sparkles} title="Der Assistent ist noch nicht verfügbar"
          text="MYNIVO AI wird in einer der nächsten Versionen freigeschaltet. Alle anderen Funktionen sind ohne KI vollständig nutzbar."
          action={<Button asChild variant="secondary" size="sm"><Link href="/einstellungen/module">Modul ausblenden</Link></Button>} />
      </Card>
    </div>
  );
}
