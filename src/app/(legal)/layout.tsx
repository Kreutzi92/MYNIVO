import Link from "next/link";
import { Logo } from "@/components/brand/logo";

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-2xl px-5 py-10">
      <Link href="/" className="mb-8 inline-block"><Logo /></Link>
      <main className="prose-legal">{children}</main>
      <nav className="mt-12 flex gap-4 border-t border-line pt-4 text-sm text-muted">
        <Link href="/datenschutz" className="hover:text-fg">Datenschutz</Link>
        <Link href="/impressum" className="hover:text-fg">Impressum</Link>
        <Link href="/uebersicht" className="ml-auto hover:text-fg">Zur App</Link>
      </nav>
    </div>
  );
}
