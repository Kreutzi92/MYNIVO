import Link from "next/link";
import { Bell, UserPlus, ChevronRight, FileLock2, LogOut, Search } from "lucide-react";
import { getAppContext } from "@/lib/server/context";
import { visibleNav } from "@/lib/nav";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/shell/page-header";
import { SignOutForm } from "@/components/shell/sign-out-form";

export const metadata = { title: "Mehr" };

export default async function MorePage() {
  const ctx = await getAppContext();
  const nav = visibleNav(ctx.settings.enabled_modules, ctx.settings.nav_order).filter((n) => n.key !== "dashboard");
  const extra = [
    { href: "/einstellungen/haushalt#einladungen", label: "Familie / Partner einladen", icon: UserPlus },
    { href: "/suche", label: "Suche", icon: Search },
    { href: "/benachrichtigungen", label: "Benachrichtigungen", icon: Bell },
  ];
  return (
    <div className="max-w-xl">
      <PageHeader title="Mehr" />
      <div className="mb-5 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {nav.map((n) => (
          <Link key={n.key} href={n.href} className="flex flex-col items-center gap-2 rounded-2xl bg-card p-3 text-center text-[13px] font-medium shadow-soft hover:bg-field">
            <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary"><n.icon className="size-5" /></span>
            {n.label}
          </Link>
        ))}
      </div>
      <Card className="divide-y divide-line overflow-hidden p-0">
        {extra.map((e) => (
          <Link key={e.href} href={e.href} className="flex items-center gap-3 px-4 py-3 hover:bg-field"><e.icon className="size-4 text-muted" /><span className="flex-1">{e.label}</span><ChevronRight className="size-4 text-muted" /></Link>
        ))}
        <Link href="/datenschutz" className="flex items-center gap-3 px-4 py-3 hover:bg-field"><FileLock2 className="size-4 text-muted" /><span className="flex-1">Datenschutz & Impressum</span><ChevronRight className="size-4 text-muted" /></Link>
        <SignOutForm>
          <button className="flex w-full items-center gap-3 px-4 py-3 text-left text-danger hover:bg-field"><LogOut className="size-4" /> Abmelden</button>
        </SignOutForm>
      </Card>
    </div>
  );
}
