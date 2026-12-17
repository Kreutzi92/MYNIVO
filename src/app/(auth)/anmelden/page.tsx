import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Anmelden" };

export default async function SignInPage({ searchParams }: PageProps<"/anmelden">) {
  const sp = await searchParams;
  const next = typeof sp.weiter === "string" ? sp.weiter : undefined;
  const linkError = sp.fehler === "link";
  return (
    <Card>
      <CardContent className="p-6">
        <h1 className="text-xl font-semibold tracking-tight">Willkommen zurück</h1>
        <p className="mt-1 text-[14px] text-muted">Melde dich an, um fortzufahren.</p>
        {linkError && (
          <p role="alert" className="mt-4 rounded-xl bg-warning-soft px-3 py-2 text-[13px] text-warning">
            Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.
          </p>
        )}
        <SignInForm next={next} google={process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true"} apple={process.env.NEXT_PUBLIC_AUTH_APPLE === "true"} />
        <p className="mt-6 text-center text-[14px] text-muted">
          Neu bei MYNIVO? <Link href={next ? `/registrieren?weiter=${encodeURIComponent(next)}` : "/registrieren"} className="font-medium text-primary hover:underline">Konto erstellen</Link>
        </p>
      </CardContent>
    </Card>
  );
}
