"use client";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { notify } from "@/components/forms/row-actions";
import { Avatar } from "@/components/shell/avatar";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { changeEmail, setAvatar, updateProfile } from "./actions";

type Profile = { first_name: string; last_name: string; display_name: string | null; birthday: string | null; color: string; avatar_path: string | null };
export const MEMBER_COLORS = ["#6366F1", "#10B981", "#F59E0B", "#EF4444", "#3B82F6", "#EC4899", "#14B8A6", "#8B5CF6", "#F97316", "#64748B"];

export function SettingsCard({ title, description, children, className, id }: { title: string; description?: string; children: React.ReactNode; className?: string; id?: string }) {
  return (
    <Card id={id} className={cn("mb-4 scroll-mt-24", className)}>
      <CardHeader><CardTitle>{title}</CardTitle>{description && <CardDescription>{description}</CardDescription>}</CardHeader>
      <div className="px-5 pb-5">{children}</div>
    </Card>
  );
}

export function ProfileSettings({ profile, email, avatarUrl, meId }: { profile: Profile; email: string; avatarUrl: string | null; meId: string }) {
  const [color, setColor] = useState(profile.color);
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const name = profile.display_name || profile.first_name || email;

  const upload = async (f: File | undefined) => {
    if (!f) return;
    const ext = ({ "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as Record<string, string>)[f.type];
    if (!ext) { toast.error("Bitte PNG, JPG oder WebP wählen."); return; }
    if (f.size > 2 * 1024 * 1024) { toast.error("Maximal 2 MB."); return; }
    setBusy(true);
    const path = `${meId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await createClient().storage.from("avatars").upload(path, f, { contentType: f.type });
    if (error) { toast.error("Upload fehlgeschlagen."); setBusy(false); return; }
    start(async () => { notify(await setAvatar(path)); setBusy(false); });
  };

  return (
    <>
      <SettingsCard title="Profil" description="Name und Farbe sehen die Mitglieder deiner Haushalte.">
        <div className="mb-5 flex items-center gap-4">
          <div className="relative">
            <Avatar name={name} url={avatarUrl} color={color} size={72} />
            {busy && <span className="absolute inset-0 grid place-items-center rounded-full bg-black/40 text-white"><Loader2 className="size-5 animate-spin" /></span>}
          </div>
          <div className="flex flex-wrap gap-2">
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label="Profilbild wählen" onChange={(e) => void upload(e.target.files?.[0])} />
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}><Camera /> Bild ändern</Button>
            {profile.avatar_path && <Button size="sm" variant="ghost" onClick={() => start(async () => { notify(await setAvatar(null)); })}><Trash2 /> Entfernen</Button>}
          </div>
        </div>
        <ActionForm action={updateProfile} className="space-y-4" resetOnSuccess={false}>
          {(s) => (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Vorname" htmlFor="p-f" error={fieldError(s, "first_name")}><Input id="p-f" name="first_name" defaultValue={profile.first_name} required autoComplete="given-name" /></Field>
                <Field label="Nachname" htmlFor="p-l"><Input id="p-l" name="last_name" defaultValue={profile.last_name} autoComplete="family-name" /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Anzeigename" htmlFor="p-d" hint="z. B. „Mama“ oder ein Spitzname"><Input id="p-d" name="display_name" defaultValue={profile.display_name ?? ""} /></Field>
                <Field label="Geburtstag" htmlFor="p-b"><Input id="p-b" type="date" name="birthday" defaultValue={profile.birthday ?? ""} /></Field>
              </div>
              <fieldset>
                <legend className="mb-1.5 text-[13px] font-medium text-muted">Deine Farbe</legend>
                <input type="hidden" name="color" value={color} />
                <div className="flex flex-wrap gap-2">
                  {MEMBER_COLORS.map((c) => <button key={c} type="button" aria-label={`Farbe ${c}`} aria-pressed={color === c} onClick={() => setColor(c)}
                    className={cn("size-8 rounded-full ring-offset-2 ring-offset-[var(--card)]", color === c && "ring-2 ring-[var(--fg)]")} style={{ background: c }} />)}
                </div>
              </fieldset>
              <SubmitButton>Speichern</SubmitButton>
            </>
          )}
        </ActionForm>
      </SettingsCard>

      <SettingsCard title="E-Mail-Adresse" description={`Aktuell: ${email}`}>
        <ActionForm action={changeEmail} className="flex flex-wrap items-end gap-2">
          {(s) => (
            <>
              <Field label="Neue E-Mail-Adresse" htmlFor="p-e" error={fieldError(s, "email")} className="min-w-[240px] flex-1"><Input id="p-e" type="email" name="email" required autoComplete="email" /></Field>
              <SubmitButton variant="secondary">Ändern</SubmitButton>
            </>
          )}
        </ActionForm>
      </SettingsCard>
    </>
  );
}
