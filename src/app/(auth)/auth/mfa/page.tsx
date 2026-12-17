import { safeRedirect } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";
import { MfaForm } from "./mfa-form";

export const metadata = { title: "Bestätigung" };

export default async function MfaPage({ searchParams }: PageProps<"/auth/mfa">) {
  const sp = await searchParams;
  return (
    <Card>
      <CardContent className="p-6">
        <h1 className="text-xl font-semibold tracking-tight">Zwei-Faktor-Bestätigung</h1>
        <p className="mt-1 text-[14px] text-muted">Gib den 6-stelligen Code aus deiner Authenticator-App ein.</p>
        <MfaForm next={safeRedirect(sp.weiter)} />
      </CardContent>
    </Card>
  );
}
