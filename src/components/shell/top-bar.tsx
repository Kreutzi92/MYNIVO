"use client";
import Link from "next/link";
import { useTheme } from "next-themes";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Search, Moon, Sun, Monitor, LogOut, Settings, User, Home, Check } from "lucide-react";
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

  useEffect(() => {
    // Benachrichtigungen in Echtzeit (RLS: nur eigene)
    const sb = createClient();
    return subscribeAuthed(sb, () => sb.channel(`notifications:${props.userId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${props.userId}` },
        () => setLive((u) => u + 1)));
  }, [props.userId]);

  return (
    <header className="glass sticky top-0 z-30 border-b border-[var(--card-edge)] pt-safe">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-4 lg:h-16 lg:px-8">
        <Link href="/uebersicht" className="lg:hidden" aria-label="Übersicht"><LogoMark className="size-7" /></Link>
        <div className="flex flex-1 justify-center lg:justify-start">
          {active && (
            <span className="inline-flex max-w-[60vw] items-center gap-1.5 truncate rounded-full bg-primary-soft px-3 py-1 text-[13px] font-medium text-primary">
              <Home className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{active.name}</span>
            </span>
          )}
        </div>
        <Link href="/suche" aria-label="Suche" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-field hover:text-fg">
          <Search className="size-[18px]" />
        </Link>
        <Link href="/benachrichtigungen" aria-label={`Benachrichtigungen${unread ? `, ${unread} ungelesen` : ""}`}
          className="relative grid size-9 place-items-center rounded-xl text-muted hover:bg-field hover:text-fg">
          <Bell className="size-[18px]" />
          {unread > 0 && <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white num">{unread > 9 ? "9+" : unread}</span>}
        </Link>
        <div className="hidden lg:block"><QuickActionButton variant="inline" /></div>
        <Dropdown>
          <DropdownTrigger className="rounded-full" aria-label="Profilmenü">
            <Avatar name={props.name} url={props.avatarUrl} color={props.color} size={34} />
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
