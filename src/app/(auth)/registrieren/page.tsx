import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { SignUpForm } from "./sign-up-form";

export const metadata = { title: "Registrieren" };

export default function SignUpPage() {
  return (
    <Card>
      <CardContent className="p-6">
        <h1 className="text-xl font-semibold tracking-tight">Konto erstellen</h1>
        <p className="mt-1 text-[14px] text-muted">Dein persönlicher Bereich – privat, bis du etwas teilst.</p>
        <SignUpForm />
        <p className="mt-6 text-center text-[14px] text-muted">
          Schon registriert? <Link href="/anmelden" className="font-medium text-primary hover:underline">Anmelden</Link>
        </p>
      </CardContent>
    </Card>
  );
}
