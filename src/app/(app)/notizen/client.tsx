"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Check, CheckSquare, Lock, Pin, PinOff, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { AutoOpen } from "@/components/forms/dialogs";
import { notify, useDelete } from "@/components/forms/row-actions";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import { noteLines, todoProgress, toggleTodo } from "@/lib/notes";
import { cn } from "@/lib/utils";
import { PrivateBadge } from "@/components/ui/private-badge";
import { createNote, deleteNote, discardIfEmpty, updateNote } from "./actions";

export type Note = { id: string; title: string; body: string; pinned: boolean; color: string | null; owner_id: string; household_id: string | null; updated_at: string };
const COLORS: (string | null)[] = [null, "#FEF3C7", "#DCFCE7", "#DBEAFE", "#FCE7F3", "#EDE9FE"];

export function NotesView({ notes, scope, householdId, canWrite, names, meId }: {
  notes: Note[]; scope: "me" | "family"; householdId: string | null; canWrite: boolean; names: Record<string, string>; meId: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(() => sp.get("id"));
  const [, start] = useTransition();

  // Gemeinsame Notizen: Änderungen anderer live übernehmen
  useEffect(() => {
    if (scope !== "family" || !householdId) return;
    const sb = createClient();
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeAuthed(sb, () => sb.channel(`notes:${householdId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "notes", filter: `household_id=eq.${householdId}` }, () => { clearTimeout(t); t = setTimeout(() => router.refresh(), 400); }));
    return () => { clearTimeout(t); stop(); };
  }, [scope, householdId, router]);

  const create = useCallback((priv = false) => {
    if (!canWrite) return;
    start(async () => {
      const r = await createNote(priv ? { visibility: "private" } : {});
      if (!r.ok) { toast.error(r.error); return; }
      setOpenId((r.data as { id: string }).id);
      const p = new URLSearchParams(sp); p.delete("neu");
      router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
    });
  }, [canWrite, sp, path, router]);

  const urlHandled = useRef(false);
  const createFromUrl = useCallback(() => { if (!urlHandled.current) { urlHandled.current = true; create(); } }, [create]);

  const list = useMemo(() => notes.filter((n) => !q || `${n.title}\n${n.body}`.toLowerCase().includes(q.toLowerCase())), [notes, q]);
  const pinned = list.filter((n) => n.pinned);
  const rest = list.filter((n) => !n.pinned);
  const open = notes.find((n) => n.id === openId) ?? null;

  return (
    <div className="space-y-4">
      <AutoOpen param="notiz" onOpen={createFromUrl} />
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Notizen durchsuchen" placeholder="Notizen durchsuchen" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
        </div>
        {canWrite && <Button onClick={() => create()}><Plus /> Notiz</Button>}
        {canWrite && scope === "family" && <Button variant="secondary" onClick={() => create(true)}><Lock /> Private Notiz</Button>}
      </div>
      {!list.length ? (
        <Card><EmptyState icon={StickyNote} title={q ? "Nichts gefunden" : "Noch keine Notizen"} text={q ? undefined : "Gedanken, Packlisten, WLAN-Passwort für Gäste – mit „- [ ]“ entstehen abhakbare Listen."} /></Card>
      ) : (
        <>
          {pinned.length > 0 && <Grid title="Angeheftet" family={scope === "family"} notes={pinned} onOpen={setOpenId} names={names} meId={meId} canWrite={canWrite} />}
          <Grid title={pinned.length ? "Weitere" : undefined} family={scope === "family"} notes={rest} onOpen={setOpenId} names={names} meId={meId} canWrite={canWrite} />
        </>
      )}
      {open && <Editor key={open.id} note={open} canWrite={canWrite} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function Grid({ title, family, notes, onOpen, names, meId, canWrite }: { title?: string; family: boolean; notes: Note[]; onOpen: (id: string) => void; names: Record<string, string>; meId: string; canWrite: boolean }) {
  if (!notes.length) return null;
  return (
    <section>
      {title && <h2 className="mb-2 text-[12px] font-medium uppercase tracking-wide text-muted">{title}</h2>}
      <div className="columns-1 gap-3 sm:columns-2 xl:columns-3 [&>*]:mb-3">
        {notes.map((n) => <NoteCard key={n.id} n={n} onOpen={() => onOpen(n.id)} author={n.owner_id !== meId ? names[n.owner_id] : undefined} canWrite={canWrite} priv={family && !n.household_id} />)}
      </div>
    </section>
  );
}

function NoteCard({ n, onOpen, author, canWrite, priv }: { n: Note; onOpen: () => void; author?: string; canWrite: boolean; priv?: boolean }) {
  const [body, setBody] = useState(n.body);
  const [seed, setSeed] = useState(n.body);
  if (seed !== n.body) { setSeed(n.body); setBody(n.body); }
  const [, start] = useTransition();
  const lines = noteLines(body).slice(0, 12);
  const prog = todoProgress(body);
  const toggle = (i: number) => {
    const next = toggleTodo(body, i);
    setBody(next);
    start(async () => { if (!notify(await updateNote(n.id, { body: next }))) setBody(body); });
  };
  return (
    <Card className="break-inside-avoid p-4 transition hover:shadow-md dark:!bg-card" style={n.color ? { background: n.color, color: "#111827" } : undefined}>
      <button type="button" onClick={onOpen} className="block w-full text-left">
        {(n.title || priv) && <p className="mb-1 flex items-center gap-1.5 font-semibold">{priv && <PrivateBadge />}{n.title}</p>}
      </button>
      <div className="space-y-0.5 text-[13px]">
        {lines.map((l) => l.kind === "todo" ? (
          <label key={l.i} className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" checked={l.done} disabled={!canWrite} onChange={() => toggle(l.i)} className="mt-0.5 size-4 accent-[var(--primary)]" />
            <span className={cn(l.done && "line-through opacity-60")}>{l.text}</span>
          </label>
        ) : (
          <button key={l.i} type="button" onClick={onOpen} className="block w-full whitespace-pre-wrap break-words text-left">{l.text || "\u00a0"}</button>
        ))}
        {noteLines(body).length > 12 && <button type="button" onClick={onOpen} className="text-muted">…</button>}
        {!n.title && !body && <button type="button" onClick={onOpen} className="text-muted">Leere Notiz</button>}
      </div>
      <p className="mt-3 flex items-center gap-2 text-[11px] opacity-60">
        {n.pinned && <Pin className="size-3" />}
        {prog.total > 0 && <span className="inline-flex items-center gap-1"><CheckSquare className="size-3" />{prog.done}/{prog.total}</span>}
        <span>{new Date(n.updated_at).toLocaleDateString("de-DE")}</span>
        {author && <span>· {author}</span>}
      </p>
    </Card>
  );
}

function Editor({ note, canWrite, onClose }: { note: Note; canWrite: boolean; onClose: () => void }) {
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [state, setState] = useState<"saved" | "dirty" | "saving">("saved");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef({ title, body });
  const saved = useRef({ title: note.title, body: note.body });
  const del = useDelete();

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const cur = latest.current;
    if (cur.title === saved.current.title && cur.body === saved.current.body) return true;
    setState("saving");
    const r = await updateNote(note.id, { title: cur.title, body: cur.body });
    if (!r.ok) { toast.error(r.error); setState("dirty"); return false; }
    saved.current = { ...cur };
    setState(latest.current.title === cur.title && latest.current.body === cur.body ? "saved" : "dirty");
    return true;
  }, [note.id]);

  const change = (patch: Partial<{ title: string; body: string }>) => {
    latest.current = { ...latest.current, ...patch };
    if (patch.title !== undefined) setTitle(patch.title);
    if (patch.body !== undefined) setBody(patch.body);
    setState("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  };
  const close = async () => {
    const ok = await flush();
    if (!ok && !confirm("Änderungen konnten nicht gespeichert werden. Trotzdem schließen?")) return;
    if (!latest.current.title.trim() && !latest.current.body.trim()) await discardIfEmpty(note.id);
    onClose();
  };
  // Beim Verlassen der Seite nicht still Daten verlieren
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (state !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [state]);

  return (
    <Dialog open onOpenChange={(o) => !o && void close()}>
      <DialogContent title={title || "Notiz"} wide>
        <div className="space-y-3">
          <Input aria-label="Titel" placeholder="Titel" value={title} readOnly={!canWrite} onChange={(e) => change({ title: e.target.value })} className="text-[16px] font-semibold" maxLength={200} />
          <Textarea aria-label="Inhalt" placeholder={"Schreib los …\n- [ ] Für eine Checkliste so beginnen"} value={body} readOnly={!canWrite} onChange={(e) => change({ body: e.target.value })} rows={14} autoFocus={!note.body} className="font-[inherit] leading-relaxed" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {canWrite && COLORS.map((c) => (
                <button key={c ?? "none"} type="button" aria-label={c ? `Farbe ${c}` : "Keine Farbe"} aria-pressed={note.color === c}
                  onClick={() => void updateNote(note.id, { color: c }).then(notify)}
                  className={cn("size-6 rounded-full border border-line", note.color === c && "ring-2 ring-primary ring-offset-1")} style={{ background: c ?? "var(--card)" }} />
              ))}
            </div>
            <div className="flex items-center gap-1">
              <span className="mr-2 text-[12px] text-muted" aria-live="polite">{state === "saving" ? "Speichert …" : state === "dirty" ? "Ungespeichert" : <span className="inline-flex items-center gap-1"><Check className="size-3" /> Gespeichert</span>}</span>
              {canWrite && <>
                <Button size="iconSm" variant="ghost" aria-label={note.pinned ? "Lösen" : "Anheften"} onClick={() => void updateNote(note.id, { pinned: !note.pinned }).then(notify)}>{note.pinned ? <PinOff /> : <Pin />}</Button>
                <Button size="iconSm" variant="ghost" aria-label="Notiz löschen" onClick={() => del("Notiz löschen?", async () => { clearTimeout(timer.current); const r = await deleteNote(note.id); if (r.ok) onClose(); return r; })}><Trash2 /></Button>
              </>}
              <Button size="sm" variant="secondary" onClick={() => void close()}>Fertig</Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
