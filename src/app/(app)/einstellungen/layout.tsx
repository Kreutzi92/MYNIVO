import { PageHeader } from "@/components/shell/page-header";
import { SubNav } from "@/components/shell/sub-nav";

export default function SettingsLayout({ children }: LayoutProps<"/einstellungen">) {
  return (
    <div>
      <PageHeader title="Einstellungen" />
      <SubNav label="Einstellungen" exact tabs={[
        { href: "/einstellungen", label: "Profil" },
        { href: "/einstellungen/haushalt", label: "Haushalt" },
        { href: "/einstellungen/sicherheit", label: "Sicherheit" },
        { href: "/einstellungen/darstellung", label: "Darstellung" },
        { href: "/einstellungen/module", label: "Module" },
        { href: "/einstellungen/benachrichtigungen", label: "Benachrichtigungen" },
        { href: "/einstellungen/datenschutz", label: "Daten & Konto" },
      ]} />
      <div className="max-w-3xl">{children}</div>
    </div>
  );
}
