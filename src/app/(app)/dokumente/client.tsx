"use client";
import { useCallback, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { toast } from "sonner";
import { AlarmClock, Download, Eye, FileImage, FileText, FolderOpen, Loader2, Pencil, Search, Trash2, Upload, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ControlledFormDialog } from "@/components/forms/dialogs";
import { ActionForm, SubmitButton, fieldError } from "@/components/forms/form-kit";
import { VisibilityField } from "@/components/forms/visibility-field";
import { RowMenu, useDelete } from "@/components/forms/row-actions";
import { AutoOpen } from "@/components/forms/dialogs";
import { createClient } from "@/lib/supabase/client";
import { addDays, formatDate } from "@/lib/dates";
import { DOC_CATEGORIES, DOC_CATEGORY_LABEL, DOC_EXT, DOC_MAX_BYTES, DOC_MIME, formatBytes, guessDocCategory, titleFromFilename, type DocCategory } from "@/lib/documents";
import type { ActionResult } from "@/lib/server/actions";
import { cn } from "@/lib/utils";
import { createDocument, deleteDocument, discardUpload, documentUrl, updateDocument } from "./actions";

export type Doc = {
  id: string; title: string; category: DocCategory; folder: string | null; tags: string[]; mime_type: string; size_bytes: number;
  expires_on: string | null; cancel_by: string | null; note: string | null; owner_id: string; created_at: string;
};

export function DocumentsView({ docs, q, cat, meId, scope, canUpload, today }: {
  docs: Doc[]; q: string; cat: DocCategory | null; meId: string; scope: "me" | "family"; canUpload: boolean; today: string;
}) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  const [term, setTerm] = useState(q);
  const [uploading, setUploading] = useState(false);
  const [edit, setEdit] = useState<Doc | null>(null);
  const [preview, setPreview] = useState<{ doc: Doc; url: string } | null>(null);
  const [, start] = useTransition();
  const del = useDelete();
  const go = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k); }
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  };
  const openFromUrl = useCallback(() => {
    if (canUpload) setUploading(true);
    const p = new URLSearchParams(sp); p.delete("neu");
    router.replace(`${path}${p.size ? `?${p}` : ""}`, { scroll: false });
  }, [canUpload, sp, path, router]);
  const deadlines = docs.flatMap((d) => [
    d.cancel_by && d.cancel_by >= today && d.cancel_by <= addDays(today, 60) ? { d, date: d.cancel_by, what: "Kündigen bis" } : null,
    d.expires_on && d.expires_on <= addDays(today, 60) ? { d, date: d.expires_on, what: d.expires_on < today ? "Abgelaufen" : "Läuft ab" } : null,
  ].filter((x): x is { d: Doc; date: string; what: string } => !!x)).sort((a, b) => a.date.localeCompare(b.date));
  const open = (d: Doc, download = false) => start(async () => {
    const r = await documentUrl(d.id, download);
    if (!r.ok) { toast.error(r.error); return; }
    const url = (r.data as { url: string }).url;
    if (download) window.location.href = url;
    else setPreview({ doc: d, url });
  });
  const folders = [...new Set(docs.map((d) => d.folder).filter(Boolean))] as string[];

  return (
    <div className="space-y-4">
      <AutoOpen param="dokument" onOpen={openFromUrl} />
      <div className="flex flex-wrap items-center gap-2">
        <form className="relative min-w-[220px] flex-1" onSubmit={(e) => { e.preventDefault(); go({ q: term.trim() || null }); }} role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input aria-label="Dokumente durchsuchen" placeholder="Suchen: Titel, Notiz, Ordner, Tag" value={term} onChange={(e) => setTerm(e.target.value)} className="pl-9" />
          {q && <button type="button" aria-label="Suche zurücksetzen" onClick={() => { setTerm(""); go({ q: null }); }} className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-field"><X className="size-4" /></button>}
        </form>
        <Select aria-label="Kategorie" value={cat ?? ""} onChange={(e) => go({ kategorie: e.target.value || null })} className="w-auto">
          <option value="">Alle Kategorien</option>
          {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{DOC_CATEGORY_LABEL[c]}</option>)}
        </Select>
        {canUpload && <Button onClick={() => setUploading(true)}><Upload /> Hochladen</Button>}
      </div>

      {deadlines.length > 0 && !q && !cat && (
        <Card className="p-4">
          <h3 className="mb-2 flex items-center gap-2 text-[14px] font-medium"><AlarmClock className="size-4 text-warning" /> Fristen in den nächsten 60 Tagen</h3>
          <ul className="space-y-1 text-[13px]">
            {deadlines.slice(0, 6).map((x) => (
              <li key={x.d.id + x.what} className="flex justify-between gap-3">
                <button type="button" className="truncate text-left hover:underline" onClick={() => open(x.d)}>{x.d.title}</button>
                <span className={cn("shrink-0 num", x.date < today ? "text-danger" : "text-warning")}>{x.what} {formatDate(x.date)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {!docs.length ? (
        <Card><EmptyState icon={FolderOpen} title={q || cat ? "Nichts gefunden" : "Noch keine Dokumente"}
          text={q || cat ? "Andere Suchbegriffe oder Kategorie probieren." : "Verträge, Rechnungen, Garantien – sicher gespeichert, nur über kurzlebige Links abrufbar."} /></Card>
      ) : (
        <Card className="px-2 py-1 sm:px-4">
          <ul className="divide-y divide-line">
            {docs.map((d) => {
              const Icon = d.mime_type === "application/pdf" ? FileText : FileImage;
              const own = d.owner_id === meId;
              return (
                <li key={d.id} className="flex items-center gap-3 px-1 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-field text-muted"><Icon className="size-5" /></span>
                  <button type="button" className="min-w-0 flex-1 text-left" onClick={() => open(d)}>
                    <p className="truncate font-medium">{d.title}</p>
                    <p className="truncate text-[12px] text-muted">
                      {DOC_CATEGORY_LABEL[d.category]}{d.folder ? ` · ${d.folder}` : ""} · {formatBytes(d.size_bytes)} · {new Date(d.created_at).toLocaleDateString("de-DE")}
                      {d.tags.length > 0 && <> · {d.tags.map((t) => `#${t}`).join(" ")}</>}
                    </p>
                  </button>
                  {d.cancel_by && d.cancel_by >= today && <Badge tone="warning" className="hidden sm:inline-flex">Kündigen bis {formatDate(d.cancel_by)}</Badge>}
                  {d.expires_on && <Badge tone={d.expires_on < today ? "danger" : "neutral"} className="hidden sm:inline-flex">{d.expires_on < today ? "abgelaufen" : `bis ${formatDate(d.expires_on)}`}</Badge>}
                  <RowMenu label={`Aktionen für ${d.title}`} items={[
                    { icon: <Eye />, text: "Ansehen", onSelect: () => open(d) },
                    { icon: <Download />, text: "Herunterladen", onSelect: () => open(d, true) },
                    { icon: <Pencil />, text: "Bearbeiten", onSelect: () => setEdit(d) },
                    { icon: <Trash2 />, text: "Löschen", danger: true, onSelect: () => del(own ? `„${d.title}“ endgültig löschen?` : `„${d.title}“ aus dem Haushalt entfernen? Die Datei bleibt im Konto der hochladenden Person.`, () => deleteDocument(d.id)) },
                  ]} />
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {uploading && <UploadDialog meId={meId} scope={scope} folders={folders} onClose={() => setUploading(false)} />}
      {edit && (
        <ControlledFormDialog title="Dokument bearbeiten" action={updateDocument} onClose={() => setEdit(null)}>
          {(s) => <><input type="hidden" name="id" value={edit.id} /><MetaFields s={s} d={edit} folders={folders} /><SubmitButton className="w-full">Speichern</SubmitButton></>}
        </ControlledFormDialog>
      )}
      {preview && (
        <Dialog open onOpenChange={(o) => !o && setPreview(null)}>
          <DialogContent title={preview.doc.title} wide>
            <div className="overflow-hidden rounded-xl bg-field">
              {preview.doc.mime_type === "application/pdf"
                ? <iframe src={preview.url} title={preview.doc.title} className="h-[70vh] w-full" />
                : preview.doc.mime_type === "image/heic"
                  ? <p className="p-6 text-[14px] text-muted">HEIC-Bilder kann der Browser meist nicht anzeigen. Bitte herunterladen.</p>
                  // eslint-disable-next-line @next/next/no-img-element -- signierte, kurzlebige URL
                  : <img src={preview.url} alt={preview.doc.title} className="mx-auto max-h-[70vh] object-contain" />}
            </div>
            <div className="mt-3 flex justify-between gap-2 text-[12px] text-muted">
              <span>Link gilt 60 Sekunden.</span>
              <Button size="sm" variant="secondary" onClick={() => open(preview.doc, true)}><Download /> Herunterladen</Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function MetaFields({ s, d, folders, guess }: { s: ActionResult | null; d?: Partial<Doc>; folders: string[]; guess?: { title: string; category: DocCategory } }) {
  return (
    <>
      <Field label="Titel" htmlFor="d-t" error={fieldError(s, "title")}><Input id="d-t" name="title" defaultValue={d?.title ?? guess?.title} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kategorie" htmlFor="d-c"><Select id="d-c" name="category" defaultValue={d?.category ?? guess?.category ?? "other"}>
          {DOC_CATEGORIES.map((c) => <option key={c} value={c}>{DOC_CATEGORY_LABEL[c]}</option>)}
        </Select></Field>
        <Field label="Ordner" htmlFor="d-f"><Input id="d-f" name="folder" list="doc-folders" defaultValue={d?.folder ?? ""} placeholder="z. B. Wohnung" /></Field>
        <datalist id="doc-folders">{folders.map((f) => <option key={f} value={f} />)}</datalist>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Gültig bis" htmlFor="d-e"><Input id="d-e" type="date" name="expires_on" defaultValue={d?.expires_on ?? ""} /></Field>
        <Field label="Kündigen bis" htmlFor="d-k" hint="Erinnerung vorher"><Input id="d-k" type="date" name="cancel_by" defaultValue={d?.cancel_by ?? ""} /></Field>
      </div>
      <Field label="Tags" htmlFor="d-g" hint="Kommagetrennt"><Input id="d-g" name="tags" defaultValue={d?.tags?.join(", ") ?? ""} placeholder="strom, wohnung" /></Field>
      <Field label="Notiz" htmlFor="d-n"><Textarea id="d-n" name="note" rows={2} defaultValue={d?.note ?? ""} /></Field>
    </>
  );
}

function UploadDialog({ meId, scope, folders, onClose }: { meId: string; scope: "me" | "family"; folders: string[]; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [path, setPath] = useState<string | null>(null);
  const [progress, setProgress] = useState<"idle" | "uploading" | "done">("idle");
  const [drag, setDrag] = useState(false);
  const saved = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const mime = f.type || (f.name.toLowerCase().endsWith(".heic") ? "image/heic" : "");
    if (!(DOC_MIME as readonly string[]).includes(mime)) { toast.error("Nur PDF, PNG, JPG, WebP oder HEIC."); return; }
    if (f.size > DOC_MAX_BYTES) { toast.error(`Datei ist zu groß (${formatBytes(f.size)}, max. 25 MB).`); return; }
    if (path) await discardUpload(path);
    setFile(f); setProgress("uploading");
    const p = `${meId}/${crypto.randomUUID()}.${DOC_EXT[mime]}`;
    const { error } = await createClient().storage.from("documents").upload(p, f, { contentType: mime, upsert: false });
    if (error) { toast.error("Upload fehlgeschlagen. Bitte erneut versuchen."); setFile(null); setProgress("idle"); return; }
    setPath(p); setProgress("done");
  };
  const close = () => { if (path && !saved.current) void discardUpload(path); onClose(); };
  const guess = file ? { title: titleFromFilename(file.name), category: guessDocCategory(file.name) } : undefined;

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent title="Dokument hochladen" description="Dateien liegen privat verschlüsselt im Speicher und sind nur über kurzlebige Links abrufbar.">
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); void pick(e.dataTransfer.files[0]); }}
          className={cn("mb-4 grid place-items-center rounded-2xl border-2 border-dashed p-6 text-center transition", drag ? "border-primary bg-primary-soft" : "border-line")}>
          {progress === "uploading" ? <p className="flex items-center gap-2 text-[14px]"><Loader2 className="size-4 animate-spin" /> Wird hochgeladen …</p>
            : file ? <p className="text-[14px]"><strong>{file.name}</strong> <span className="text-muted">· {formatBytes(file.size)}</span></p>
              : <p className="text-[14px] text-muted">Datei hierher ziehen oder</p>}
          <input ref={inputRef} type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,application/pdf,image/*" capture={undefined} className="sr-only" id="doc-file" aria-label="Datei auswählen"
            onChange={(e) => void pick(e.target.files?.[0])} />
          <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => inputRef.current?.click()} disabled={progress === "uploading"}>
            {file ? "Andere Datei" : "Datei auswählen"}
          </Button>
          <p className="mt-2 text-[11px] text-muted">PDF, PNG, JPG, WebP, HEIC · max. 25 MB</p>
        </div>
        {progress === "done" && path && (
          <ActionForm key={path} action={createDocument} className="space-y-4" onSuccess={() => { saved.current = true; onClose(); }}>
            {(s) => (
              <>
                <input type="hidden" name="storage_path" value={path} />
                <MetaFields s={s} folders={folders} guess={guess} />
                <VisibilityField scope={scope} />
                <SubmitButton className="w-full">Speichern</SubmitButton>
              </>
            )}
          </ActionForm>
        )}
      </DialogContent>
    </Dialog>
  );
}
