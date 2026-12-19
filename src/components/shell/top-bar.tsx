"use client";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Search, Moon, Sun, Monitor, LogOut, Settings, User, Home, Check, ChevronDown, ChevronRight } from "lucide-react";
import { NAV } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { QuickActionButton } from "./quick-actions";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "@/components/ui/dropdown";
import { Avatar } from "@/components/shell/avatar";
import { LogoMark } from "@/components/brand/logo";
import { saveTheme, setActiveHousehold } from "@/app/(app)/shell-actions";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { SignOutForm } from "./sign-out-form";

export function TopBar(props: {
  scope: "me" | "family";
  name: string;
  avatarUrl: string | null;
  color: string;
  unread: number;
  userId: string;
  households: { id: string; name: string }[];
  activeHouseholdId: string | null;
}) {
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  // Server-Zähler + live eingetroffene Benachrichtigungen; bei neuem Server-Wert zurücksetzen
  const [base, setBase] = useState(props.unread);
  const [live, setLive] = useState(0);
  if (base !== props.unread) { setBase(props.unread); setLive(0); }
  const unread = props.unread + live;
  const [, start] = useTransition();
  const active = props.households.find((h) => h.id === props.activeHouseholdId);
  const pathname = usePathname();
  const section = [...NAV, { href: "/suche", label: "Suche" }, { href: "/benachrichtigungen", label: "Benachrichtigungen" }, { href: "/mehr", label: "Mehr" }]
    .find((n) => pathname === n.href || pathname.startsWith(n.href + "/"))?.label;
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 30_000);
    // ⌘K / Strg+K öffnet die Suche
    const onKey = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); router.push("/suche"); } };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(first); clearInterval(t); window.removeEventListener("keydown", onKey); };
  }, [router]);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

  useEffect(() => {
    // Benachrichtigungen in Echtzeit (RLS: nur eigene)
    const sb = createClient();
    return subscribeAuthed(sb, () => sb.channel(`notifications:${props.userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${props.userId}` },
        () => setLive((u) => u + 1)));
  }, [props.userId]);

  return (
    <header className="glass sticky top-0 z-30 border-b border-[var(--card-edge)] pt-safe lg:border-0 lg:bg-transparent lg:[backdrop-filter:none] lg:[-webkit-backdrop-filter:none] lg:shadow-none lg:static">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-4 lg:h-[76px] lg:gap-3 lg:px-8">
        <Link href="/uebersicht" className="lg:hidden" aria-label="Übersicht"><LogoMark className="size-7" /></Link>
        {/* Mobil: Haushalt-Chip */}
        <div className="flex flex-1 justify-center lg:hidden">
          {active && (
            <span className="inline-flex max-w-[60vw] items-center gap-1.5 truncate rounded-full bg-primary-soft px-3 py-1 text-[13px] font-medium text-primary">
              <Home className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{active.name}</span>
            </span>
          )}
        </div>
        {/* Desktop: Breadcrumb + Live-Datum */}
        <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
          <nav aria-label="Brotkrumen" className="glass-card inline-flex items-center gap-1.5 rounded-full py-1.5 pl-3.5 pr-1.5 text-[13px]">
            <Link href="/uebersicht" className="font-semibold tracking-tight">{active?.name ?? "MYNIVO"}</Link>
            {section && <><ChevronRight className="size-3.5 text-muted" aria-hidden /><span className="rounded-full bg-field px-2.5 py-0.5 font-medium">{section}</span></>}
          </nav>
          <span className="inline-flex items-center gap-2 text-[12.5px] text-muted num" suppressHydrationWarning>
            <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-success" /></span>
            {now ? <>{now.toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "short" })} <span className="font-semibold text-fg">{now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}</span></> : "\u00a0"}
          </span>
        </div>
        <Link href="/suche" aria-label="Suche" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-field hover:text-fg lg:hidden">
          <Search className="size-[18px]" />
        </Link>
        <Link href="/suche" className="glass-card hidden h-11 w-[300px] items-center gap-2.5 rounded-full pl-4 pr-1.5 text-[13.5px] text-muted transition hover:text-fg xl:flex">
          <Search className="size-4 shrink-0" aria-hidden /><span className="flex-1 truncate whitespace-nowrap">Suchen …</span>
          <kbd className="rounded-full bg-field px-2 py-1 font-sans text-[11px] font-medium">{mac ? "⌘K" : "Strg K"}</kbd>
        </Link>
        <Link href="/suche" aria-label="Suche" className="glass-card hidden size-11 place-items-center rounded-full text-muted hover:text-fg lg:grid xl:hidden">
          <Search className="size-[18px]" />
        </Link>
        <Link href="/benachrichtigungen" aria-label={`Benachrichtigungen${unread ? `, ${unread} ungelesen` : ""}`}
          className="relative grid size-9 place-items-center rounded-xl text-muted hover:bg-field hover:text-fg lg:glass-card lg:size-11 lg:rounded-full">
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white num lg:right-1.5 lg:top-1.5">{unread > 9 ? "9+" : unread}</span>}
        </Link>
        <div className="hidden lg:block"><QuickActionButton variant="inline" /></div>
        <Dropdown>
          <DropdownTrigger className={cn("rounded-full", "lg:glass-card lg:flex lg:items-center lg:gap-2.5 lg:py-1 lg:pl-1 lg:pr-3")} aria-label="Profilmenü">
            <Avatar name={props.name} url={props.avatarUrl} color={props.color} size={34} />
            <span className="hidden text-left leading-tight lg:block">
              <span className="block max-w-[140px] truncate text-[13.5px] font-semibold">{props.name}</span>
              <span className="block max-w-[140px] truncate text-[11.5px] text-muted">{active ? active.name : "Mein Bereich"}</span>
            </span>
            <ChevronDown className="hidden size-4 text-muted lg:block" aria-hidden />
          </DropdownTrigger>
          <DropdownContent className="w-64">
            <DropdownLabel>{props.name}</DropdownLabel>
            <DropdownItem onSelect={() => router.push("/einstellungen")}><User /> Profil</DropdownItem>
            <DropdownItem onSelect={() => router.push("/einstellungen")}><Settings /> Einstellungen</DropdownItem>
            {props.households.length > 0 && (
              <>
                <DropdownSeparator />
                <DropdownLabel>Haushalt</DropdownLabel>
                {props.households.map((h) => (
                  <DropdownItem key={h.id} onSelect={() => start(() => setActiveHousehold(h.id))}>
                    <Home /> <span className="flex-1 truncate">{h.name}</span>
                    {h.id === props.activeHouseholdId && <Check className="!text-primary" />}
                  </DropdownItem>
                ))}
              </>
            )}
            <DropdownSeparator />
            <DropdownLabel>Darstellung</DropdownLabel>
            {([["system", "System", Monitor], ["light", "Hell", Sun], ["dark", "Dunkel", Moon]] as const).map(([v, l, I]) => (
              <DropdownItem key={v} onSelect={(e) => { e.preventDefault(); setTheme(v); void saveTheme(v as "system" | "light" | "dark"); }}>
                <I /> <span className="flex-1">{l}</span>{theme === v && <Check className="!text-primary" />}
              </DropdownItem>
            ))}
            <DropdownSeparator />
            <SignOutForm>
              <button className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[14px] text-danger hover:bg-danger-soft">
                <LogOut className="size-4" /> Abmelden
              </button>
            </SignOutForm>
          </DropdownContent>
        </Dropdown>
      </div>
    </header>
  );
}
