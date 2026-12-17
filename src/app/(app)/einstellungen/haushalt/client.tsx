"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, Crown, Link2, Mail, Share2, LogOut, Plus, Trash2, UserMinus, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { ActionButton } from "@/components/forms/dialogs";
import { notify } from "@/components/forms/row-actions";
import { Avatar } from "@/components/shell/avatar";
import { setActiveHousehold } from "@/app/(app)/shell-actions";
import { formatDateTime } from "@/lib/tz";
import { SettingsCard } from "../client";
import {
  changeRole, createEmailInvite, createHousehold, createInvite, deleteHousehold, joinHousehold, leaveHousehold,
  removeMember, renameHousehold, revokeInvite, transferOwnership,
} from "../actions";

type Role = "owner" | "admin" | "adult" | "teen" | "child" | "guest";
type Props = {
  meId: string;
  households: { id: string; name: string; role: string }[];
  active: { id: string; name: string; type: string; role: Role; level: number } | null;
  members: { id: string; name: string; color: string; role: Role; roleLabel: string }[];
  invites: { id: string; code: string; role: Role; expires_at: string; max_uses: number; use_count: number; revoked_at: string | null; email: string | null }[];
};

const ROLE_OPTIONS: { value: Exclude<Role, "owner">; label: string; hint: string }[] = [
  { value: "admin", label: "Administrator", hint: "Verwaltet Mitglieder und Einstellungen" },
  { value: "adult", label: "Erwachsener", hint: "Voller Zugriff auf gemeinsame Inhalte" },
  { value: "teen", label: "Jugendlicher", hint: "Eingeschränkt, keine Finanzen & Dokumente" },
  { value: "child", label: "Kind", hint: "Aufgaben, Kalender, Einkauf" },
  { value: "guest", label: "Gast", hint: "Nur lesen, keine sensiblen Bereiche" },
];
const TYPE_LABEL: Record<string, string> = { single: "Single", couple: "Paar", family: "Familie", flatshare: "WG", patchwork: "Patchwork" };

export function HouseholdSettings({ meId, households, active, members, invites }: Props) {
  const isAdmin = (active?.level ?? -1) >= 4;
  const isOwner = active?.role === "owner";
  // Allein im Haushalt? Dann ist „Beitreten“ meist das, was man sucht (z. B. nach einer Einladung) – nach oben.
  const alone = !active || members.length <= 1;
  return (
    <>
      {households.length > 1 && <SwitchCard households={households} activeId={active?.id ?? null} />}
      {alone && <JoinCard highlight />}

      {active ? (
        <>
          <SettingsCard title={active.name} description={`${TYPE_LABEL[active.type] ?? active.type} · deine Rolle: ${members.find((m) => m.id === meId)?.roleLabel ?? "–"}`}>
            {isAdmin && (
              <ActionForm action={renameHousehold} className="flex items-end gap-2" resetOnSuccess={false}>
                {(s) => (
                  <>
                    <input type="hidden" name="id" value={active.id} />
                    <Field label="Name des Haushalts" htmlFor="hh-name" error={fieldError(s, "name")} className="flex-1">
                      <Input id="hh-name" name="name" defaultValue={active.name} maxLength={80} required />
                    </Field>
                    <SubmitButton variant="secondary">Umbenennen</SubmitButton>
                  </>
                )}
              </ActionForm>
            )}
          </SettingsCard>

          <SettingsCard title="Mitglieder" description={`${members.length} ${members.length === 1 ? "Person" : "Personen"}`}>
            <ul className="divide-y divide-line">
              {members.map((m) => (
                <MemberRow key={m.id} m={m} me={m.id === meId} householdId={active.id} canManage={isAdmin && m.role !== "owner" && m.id !== meId} canTransfer={isOwner && m.id !== meId && m.role !== "child" && m.role !== "guest"} />
              ))}
            </ul>
          </SettingsCard>

          {isAdmin && <Invites householdId={active.id} invites={invites} />}

          <SettingsCard title="Haushalt verlassen oder löschen" className="border-danger/30">
            <div className="flex flex-wrap gap-2">
              {!isOwner && (
                <ActionButton variant="secondary" confirm={`„${active.name}“ wirklich verlassen? Deine privaten Inhalte bleiben erhalten, gemeinsame Inhalte bleiben im Haushalt.`} run={() => leaveHousehold(active.id)}>
                  <LogOut /> Haushalt verlassen
                </ActionButton>
              )}
              {isOwner && <DeleteHousehold id={active.id} name={active.name} />}
            </div>
            {isOwner && members.length > 1 && (
              <p className="mt-3 text-sm text-muted">Um den Haushalt zu verlassen, übertrage zuerst die Eigentümerschaft an ein erwachsenes Mitglied.</p>
            )}
          </SettingsCard>
        </>
      ) : (
        <SettingsCard title="Noch kein gemeinsamer Haushalt" description="Gründe einen Haushalt oder tritt mit einem Einladungscode bei. Deine privaten Daten bleiben privat.">
          <p className="text-sm text-muted">Du nutzt MYNIVO aktuell allein in „Mein Bereich“.</p>
        </SettingsCard>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <SettingsCard title="Neuen Haushalt gründen" className="mb-0">
          <ActionForm action={createHousehold} className="space-y-3">
            {(s) => (
              <>
                <Field label="Name" htmlFor="new-name" error={fieldError(s, "name")}><Input id="new-name" name="name" placeholder="z. B. Familie Sonnberg" required /></Field>
                <Field label="Art" htmlFor="new-type">
                  <Select id="new-type" name="type" defaultValue="family">
                    <option value="couple">Paar</option><option value="family">Familie</option>
                    <option value="flatshare">WG</option><option value="patchwork">Patchwork</option>
                  </Select>
                </Field>
                <SubmitButton><Plus /> Gründen</SubmitButton>
              </>
            )}
          </ActionForm>
        </SettingsCard>
        {!alone && <JoinCard />}
      </div>
    </>
  );
}

function SwitchCard({ households, activeId }: { households: Props["households"]; activeId: string | null }) {
  const [pending, start] = useTransition();
  return (
    <SettingsCard title="Aktiver Haushalt" description="„Unsere Familie“ zeigt immer den aktiven Haushalt.">
      <div className="flex flex-wrap gap-2">
        {households.map((h) => (
          <Button key={h.id} size="sm" variant={h.id === activeId ? "primary" : "secondary"} disabled={pending || h.id === activeId}
            onClick={() => start(async () => { await setActiveHousehold(h.id); toast.success(`„${h.name}“ ist jetzt aktiv.`); })}>
            {h.id === activeId && <Check />} {h.name} <span className="text-xs opacity-70">· {h.role}</span>
          </Button>
        ))}
      </div>
    </SettingsCard>
  );
}

function MemberRow({ m, me, householdId, canManage, canTransfer }: { m: Props["members"][number]; me: boolean; householdId: string; canManage: boolean; canTransfer: boolean }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <Avatar name={m.name} color={m.color} size={36} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{m.name}{me && <span className="text-muted"> (du)</span>}</p>
        {!canManage && <p className="text-sm text-muted">{m.role === "owner" && <Crown className="mr-1 inline size-3.5" />}{m.roleLabel}</p>}
      </div>
      {canManage && (
        <Select aria-label={`Rolle von ${m.name}`} value={m.role} disabled={pending} className="w-auto"
          onChange={(e) => { const role = e.target.value; start(async () => { notify(await changeRole(householdId, m.id, role)); }); }}>
          {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
      )}
      {canTransfer && (
        <ActionButton size="sm" variant="ghost" title="Eigentümerschaft übertragen" confirm={`${m.name} wird Eigentümer:in. Du wirst Administrator. Fortfahren?`} run={() => transferOwnership(householdId, m.id)}>
          <Crown /> <span className="sr-only md:not-sr-only">Übertragen</span>
        </ActionButton>
      )}
      {canManage && (
        <ActionButton size="sm" variant="ghost" className="text-danger" aria-label={`${m.name} entfernen`} confirm={`${m.name} aus dem Haushalt entfernen? Gemeinsame Inhalte bleiben im Haushalt.`} run={() => removeMember(householdId, m.id)}>
          <UserMinus />
        </ActionButton>
      )}
    </li>
  );
}

function Invites({ householdId, invites }: { householdId: string; invites: Props["invites"] }) {
  const [role, setRole] = useState<Exclude<Role, "owner">>("adult");
  const [ttl, setTtl] = useState(72);
  const [uses, setUses] = useState(1);
  const [email, setEmail] = useState("");
  const [mailed, setMailed] = useState<string | null>(null);
  const [created, setCreated] = useState<{ code: string; link: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const inviteByMail = () => start(async () => {
    const r = await createEmailInvite(householdId, email, role);
    if (!r.ok) { toast.error(r.error); return; }
    toast.success(r.message!);
    setMailed(email.trim().toLowerCase());
    setEmail("");
    router.refresh();
  });
  const create = () => start(async () => {
    const r = await createInvite(householdId, role, ttl, uses);
    if (!r.ok) { toast.error(r.error); return; }
    setCreated({ code: r.data!.code, link: `${window.location.origin}/einladung/${r.data!.token}` });
    router.refresh();
  });
  const copy = async (text: string, what: string) => {
    try { await navigator.clipboard.writeText(text); toast.success(`${what} kopiert.`); } catch { toast.error("Kopieren nicht möglich."); }
  };
  // Teilen-Menü des Handys (WhatsApp, iMessage …); ohne Unterstützung wird der Text kopiert
  const share = async (text: string) => {
    if (navigator.share) {
      try { await navigator.share({ title: "Einladung zu MYNIVO", text }); } catch { /* abgebrochen */ }
    } else copy(text, "Einladung");
  };
  const mailText = (to: string) =>
    `Ich habe dich in unseren Haushalt bei MYNIVO eingeladen. Registriere dich mit dieser E-Mail-Adresse (${to}) – nach der Bestätigung gehörst du automatisch dazu: ${window.location.origin}/registrieren?email=${encodeURIComponent(to)}`;
  const forever = (d: string) => d === "infinity" || new Date(d).getFullYear() > 9000;

  return (
    <SettingsCard id="einladungen" title="Einladungen" description="Mitglieder bleiben dauerhaft im Haushalt, bis du sie entfernst.">
      <p className="text-sm font-medium">Per E-Mail einladen <Badge>empfohlen</Badge></p>
      <p className="mt-1 text-sm text-muted">Gilt unbegrenzt. Sobald sich die Person mit dieser Adresse registriert und sie bestätigt, gehört sie automatisch dazu.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field label="E-Mail-Adresse" htmlFor="inv-email">
          <Input id="inv-email" type="email" inputMode="email" autoComplete="off" placeholder="name@beispiel.de" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Rolle" htmlFor="inv-role">
          <Select id="inv-role" value={role} onChange={(e) => setRole(e.target.value as typeof role)}>
            {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
          </Select>
        </Field>
      </div>
      <p className="mt-2 text-sm text-muted">{ROLE_OPTIONS.find((r) => r.value === role)?.hint}</p>
      <Button className="mt-3" onClick={inviteByMail} disabled={pending || !email.includes("@")}><Mail /> Einladen</Button>

      {mailed && (
        <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4" role="status">
          <p className="text-sm">Eingeladen: <strong>{mailed}</strong>. Gib kurz Bescheid, damit sie sich registriert:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => share(mailText(mailed))}><Share2 /> Nachricht senden</Button>
            <Button size="sm" variant="secondary" asChild>
              <a href={`mailto:${mailed}?subject=${encodeURIComponent("Einladung zu MYNIVO")}&body=${encodeURIComponent(mailText(mailed))}`}><Mail /> Per E-Mail</a>
            </Button>
          </div>
        </div>
      )}

      <details className="mt-6 border-t border-line pt-4">
        <summary className="cursor-pointer text-sm font-medium">Oder mit Code bzw. Link einladen</summary>
        <p className="mt-1 text-sm text-muted">Für Personen ohne bekannte E-Mail-Adresse. Code und Link sind aus Sicherheitsgründen zeitlich begrenzt – die Mitgliedschaft selbst nicht.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Code gültig für" htmlFor="inv-ttl">
            <Select id="inv-ttl" value={ttl} onChange={(e) => setTtl(Number(e.target.value))}>
              <option value={24}>24 Stunden</option><option value={72}>3 Tage</option><option value={168}>7 Tage</option><option value={336}>14 Tage</option>
            </Select>
          </Field>
          <Field label="Nutzungen" htmlFor="inv-uses">
            <Select id="inv-uses" value={uses} onChange={(e) => setUses(Number(e.target.value))}>
              {[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}
            </Select>
          </Field>
        </div>
        <Button className="mt-3" variant="secondary" onClick={create} disabled={pending}><Plus /> Code erstellen</Button>
        {created && (
          <div className="mt-4 rounded-xl border border-primary/30 bg-primary/5 p-4" role="status">
            <p className="text-sm text-muted">Einladungscode</p>
            <div className="flex items-center gap-2">
              <span className="num text-2xl font-semibold tracking-[0.3em]" data-testid="invite-code">{created.code}</span>
              <Button size="icon" variant="ghost" aria-label="Code kopieren" onClick={() => copy(created.code, "Code")}><Copy /></Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => share(`Komm in unseren Haushalt bei MYNIVO: ${created.link}\n(oder Code ${created.code} bei der Einrichtung eingeben)`)}><Share2 /> Einladung senden</Button>
              <Button size="sm" variant="secondary" onClick={() => copy(created.link, "Link")}><Link2 /> Link kopieren</Button>
            </div>
          </div>
        )}
      </details>

      {invites.length > 0 && (
        <>
          <p className="mt-6 text-sm font-medium">Offene Einladungen</p>
          <ul className="mt-1 divide-y divide-line">
            {invites.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2 text-sm">
                {i.email ? <span className="min-w-0 truncate font-medium">{i.email}</span> : <span className="num font-medium tracking-widest">{i.code}</span>}
                <Badge>{ROLE_OPTIONS.find((r) => r.value === i.role)?.label ?? i.role}</Badge>
                <span className="flex-1 truncate text-muted">{forever(i.expires_at) ? "unbegrenzt gültig" : `bis ${formatDateTime(i.expires_at)} · ${i.use_count}/${i.max_uses}`}</span>
                <ActionButton size="sm" variant="ghost" aria-label={`Einladung ${i.email ?? i.code} widerrufen`} run={() => revokeInvite(i.id)}><Trash2 /></ActionButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </SettingsCard>
  );
}

function DeleteHousehold({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="danger" onClick={() => setOpen(true)}><Trash2 /> Haushalt löschen</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Haushalt löschen" description="Alle gemeinsamen Inhalte (Kalender, Listen, Finanzen, Dokumente des Haushalts) werden endgültig gelöscht. Private Inhalte aller Mitglieder bleiben erhalten.">
          <Field label={`Zur Bestätigung „${name}“ eingeben`} htmlFor="del-hh">
            <Input id="del-hh" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />
          </Field>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>Abbrechen</Button>
            <Button variant="danger" disabled={confirm.trim() !== name || pending}
              onClick={() => start(async () => { if (notify(await deleteHousehold(id, confirm.trim()))) setOpen(false); })}>
              Endgültig löschen
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function JoinCard({ highlight = false }: { highlight?: boolean }) {
  return (
    <SettingsCard id="beitreten" title={highlight ? "Eingeladen worden? Hier beitreten" : "Haushalt beitreten"}
      description={highlight ? "Gib den 8-stelligen Code ein, den du bekommen hast. Danach seid ihr in einem gemeinsamen Haushalt." : undefined}
      className={highlight ? "border-primary/40" : "mb-0"}>
      <ActionForm action={joinHousehold} className="space-y-3">
        {(s) => (
          <>
            <Field label="Einladungscode" htmlFor="join-code" error={fieldError(s, "code")} hint="8 Zeichen, vom Admin des Haushalts">
              <Input id="join-code" name="code" maxLength={9} autoCapitalize="characters" className="text-center tracking-[0.3em] uppercase num" required />
            </Field>
            <SubmitButton variant={highlight ? "primary" : "secondary"}>Beitreten</SubmitButton>
          </>
        )}
      </ActionForm>
    </SettingsCard>
  );
}
