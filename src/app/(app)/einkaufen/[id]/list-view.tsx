"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import {
  ArrowLeft, Check, MoreHorizontal, Pencil, Archive, Trash2, Star, ShoppingBag, Loader2, Plus, Wifi, WifiOff, X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { subscribeAuthed } from "@/lib/supabase/realtime";
import type { Database } from "@/lib/supabase/database.types";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "@/components/ui/dropdown";
import { ControlledFormDialog } from "@/components/forms/dialogs";
import { SubmitButton, fieldError } from "@/components/forms/form-kit";
import { Avatar } from "@/components/shell/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { CATEGORY_LABEL, CATEGORY_ORDER, SHOP_CATEGORIES, estimateTotal, formatQty } from "@/lib/shopping";
import { centsToInput, formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { addItems, archiveList, completeShopping, deleteList, saveItem, saveList, toggleFavorite } from "../actions";
import { ListFields } from "../client";

type Item = Database["public"]["Tables"]["shopping_items"]["Row"];
type Product = { id: string; name: string; is_favorite: boolean; last_price_cents: number | null; category: string };
type People = Record<string, { name: string; color: string | null }>;

export function ListView({ list, initialItems, products, accounts, people, me, scope }: {
  list: { id: string; name: string; store: string | null; budget_cents: number | null; archived: boolean; household_id: string | null };
  initialItems: Item[]; products: Product[]; accounts: { id: string; name: string; shared: boolean }[];
  people: People; me: { id: string; name: string }; scope: "me" | "family"; today: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(initialItems);
  const [online, setOnline] = useState<{ id: string; name: string }[]>([]);
  const [live, setLive] = useState<"connecting" | "live" | "offline">("connecting");
  const [editItem, setEditItem] = useState<Item | null>(null);
  const [editList, setEditList] = useState(false);
  const [complete, setComplete] = useState<string | null>(null);
  const [, start] = useTransition();
  const sb = createClient();

  // Serverstand übernehmen (z. B. nach router.refresh)
  const [seed, setSeed] = useState(initialItems);
  if (seed !== initialItems) { setSeed(initialItems); setItems(initialItems); }

  // Realtime: Änderungen aller Mitglieder sofort übernehmen + Anwesenheit
  useEffect(() => {
    const stop = subscribeAuthed(sb, () => { const ch = sb.channel(`list:${list.id}`, { config: { presence: { key: me.id } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_items", filter: `list_id=eq.${list.id}` }, (payload) => {
        if (payload.eventType === "DELETE") {
          const id = (payload.old as { id?: string }).id;
          setItems((xs) => xs.filter((x) => x.id !== id));
        } else {
          const row = payload.new as Item;
          setItems((xs) => {
            const i = xs.findIndex((x) => x.id === row.id);
            if (i === -1) return [...xs, row];
            const copy = xs.slice(); copy[i] = row; return copy;
          });
        }
      })
      .on("presence", { event: "sync" }, () => {
        const state = ch.presenceState<{ name: string }>();
        setOnline(Object.entries(state).filter(([k]) => k !== me.id).map(([k, v]) => ({ id: k, name: v[0]?.name ?? "Jemand" })));
      })
      ; return ch; }, (status, ch) => {
        if (status === "SUBSCRIBED") { setLive("live"); void ch.track({ name: me.name }); }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") setLive("offline");
      });
    const goOffline = () => setLive("offline");
    const goOnline = () => { setLive("connecting"); router.refresh(); };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => { stop(); window.removeEventListener("offline", goOffline); window.removeEventListener("online", goOnline); };
  }, [sb, list.id, me.id, me.name, router]);

  const open = items.filter((i) => !i.checked);
  const inCart = items.filter((i) => i.checked && !i.receipt_id);
  const groups = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of open) m.set(i.category, [...(m.get(i.category) ?? []), i]);
    return [...m.entries()].sort((a, b) => (CATEGORY_ORDER[a[0]] ?? 99) - (CATEGORY_ORDER[b[0]] ?? 99));
  }, [open]);
  const estimate = estimateTotal(items);
  const cartTotal = estimateTotal(inCart);

  const patch = async (id: string, change: Partial<Item>) => {
    const before = items;
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...change } : x)));
    const { error } = await sb.from("shopping_items").update(change).eq("id", id);
    if (error) { setItems(before); toast.error("Konnte nicht gespeichert werden. Bist du offline?"); }
  };
  const toggle = (i: Item) => patch(i.id, i.checked
    ? { checked: false, checked_by: null, checked_at: null }
    : { checked: true, checked_by: me.id, checked_at: new Date().toISOString() });
  const remove = async (i: Item) => {
    const before = items;
    setItems((xs) => xs.filter((x) => x.id !== i.id));
    const { error } = await sb.from("shopping_items").delete().eq("id", i.id);
    if (error) { setItems(before); toast.error("Löschen fehlgeschlagen."); }
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center gap-2">
        <Link href="/einkaufen" className="grid size-9 place-items-center rounded-xl text-muted hover:bg-field" aria-label="Zurück zu den Listen"><ArrowLeft className="size-4" /></Link>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[18px] font-semibold tracking-tight">{list.name}</h2>
          <p className="flex items-center gap-2 text-[12px] text-muted">
            {list.store && <span>{list.store}</span>}
            <LiveBadge state={live} />
            {online.length > 0 && (
              <span className="flex items-center gap-1">
                <span className="flex -space-x-1.5">{online.slice(0, 3).map((o) => <Avatar key={o.id} name={o.name} color={people[o.id]?.color ?? undefined} size={18} className="ring-2 ring-bg" />)}</span>
                {online.length === 1 ? `${online[0].name} ist auch hier` : `${online.length} weitere hier`}
              </span>
            )}
          </p>
        </div>
        <Dropdown>
          <DropdownTrigger className="grid size-9 place-items-center rounded-xl text-muted hover:bg-field" aria-label="Listenaktionen"><MoreHorizontal className="size-4" /></DropdownTrigger>
          <DropdownContent>
            <DropdownItem onSelect={() => setEditList(true)}><Pencil /> Bearbeiten</DropdownItem>
            <DropdownItem onSelect={() => start(async () => { const r = await archiveList(list.id, !list.archived); if (r.ok) { toast.success(r.message!); router.push("/einkaufen"); } else toast.error(r.error); })}><Archive /> {list.archived ? "Wiederherstellen" : "Archivieren"}</DropdownItem>
            <DropdownItem className="text-danger" onSelect={() => { if (confirm("Liste mit allen Artikeln löschen?")) start(async () => { const r = await deleteList(list.id); if (r.ok) { toast.success(r.message!); router.push("/einkaufen"); } else toast.error(r.error); }); }}><Trash2 /> Löschen</DropdownItem>
          </DropdownContent>
        </Dropdown>
      </div>

      {list.budget_cents ? (
        <Card className="p-4">
          <div className="mb-2 flex justify-between text-[12px] num"><span className="text-muted">Geschätzt</span><span>{formatCents(estimate)} von {formatCents(list.budget_cents)}</span></div>
          <Progress value={(estimate / list.budget_cents) * 100} tone={estimate > list.budget_cents ? "danger" : estimate > list.budget_cents * 0.9 ? "warning" : "primary"} label="Budget der Liste" />
        </Card>
      ) : null}

      <QuickAdd listId={list.id} products={products} openItems={open} onAdded={() => router.refresh()} />

      {items.length === 0 ? (
        <Card><EmptyState icon={ShoppingBag} title="Die Liste ist leer" text="Tippe oben z. B. „2 kg Äpfel, Milch, Brot“ – Abteilungen werden automatisch erkannt." /></Card>
      ) : (
        <div className="space-y-4">
          {groups.map(([cat, list]) => (
            <section key={cat} aria-label={CATEGORY_LABEL[cat] ?? cat}>
              <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-muted">{CATEGORY_LABEL[cat] ?? cat}</h3>
              <Card className="divide-y divide-line overflow-hidden">
                <AnimatePresence initial={false}>
                  {list.map((i) => <ItemRow key={i.id} item={i} people={people} meId={me.id} onToggle={() => toggle(i)} onEdit={() => setEditItem(i)} onRemove={() => remove(i)} />)}
                </AnimatePresence>
              </Card>
            </section>
          ))}
          {inCart.length > 0 && (
            <section aria-label="Im Korb">
              <h3 className="mb-1.5 px-1 text-[12px] font-medium uppercase tracking-wide text-muted">Im Korb ({inCart.length})</h3>
              <Card className="divide-y divide-line overflow-hidden opacity-80">
                <AnimatePresence initial={false}>
                  {inCart.map((i) => <ItemRow key={i.id} item={i} people={people} meId={me.id} onToggle={() => toggle(i)} onEdit={() => setEditItem(i)} onRemove={() => remove(i)} />)}
                </AnimatePresence>
              </Card>
            </section>
          )}
        </div>
      )}

      {inCart.length > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] z-20 px-4 lg:bottom-6 lg:left-auto lg:right-8 lg:px-0">
          <Button size="lg" className="w-full shadow-pop lg:w-auto" onClick={() => setComplete(crypto.randomUUID())}>
            <Check /> Einkauf abschließen · {inCart.length} Artikel{cartTotal ? ` · ≈ ${formatCents(cartTotal)}` : ""}
          </Button>
        </div>
      )}

      {editItem && <EditItemDialog item={editItem} onClose={() => setEditItem(null)} products={products} />}
      {editList && (
        <ControlledFormDialog title="Liste bearbeiten" action={saveList} onClose={() => setEditList(false)}>
          {(s) => <ListFields l={list} scope={scope} s={s} />}
        </ControlledFormDialog>
      )}
      {complete && (
        <CompleteDialog idemKey={complete} listId={list.id} store={list.store} count={inCart.length} suggested={cartTotal} accounts={accounts}
          preferShared={!!list.household_id} onClose={() => setComplete(null)} onDone={() => { setComplete(null); router.refresh(); }} />
      )}
    </div>
  );
}

function LiveBadge({ state }: { state: "connecting" | "live" | "offline" }) {
  if (state === "live") return <span className="inline-flex items-center gap-1 text-success"><Wifi className="size-3" /> Live</span>;
  if (state === "offline") return <span className="inline-flex items-center gap-1 text-warning"><WifiOff className="size-3" /> Offline – Änderungen werden ggf. nicht übertragen</span>;
  return <span className="inline-flex items-center gap-1"><Loader2 className="size-3 animate-spin" /> Verbinde …</span>;
}

function ItemRow({ item, people, meId, onToggle, onEdit, onRemove }: { item: Item; people: People; meId: string; onToggle: () => void; onEdit: () => void; onRemove: () => void }) {
  const by = item.checked ? item.checked_by : item.added_by;
  const who = by && by !== meId ? people[by] : null;
  const price = item.actual_price_cents ?? item.est_price_cents;
  return (
    <motion.div layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.18 }}
      className="flex items-center gap-3 px-3 py-2">
      <button type="button" onClick={onToggle} aria-pressed={item.checked} aria-label={item.checked ? `${item.name} zurück auf die Liste` : `${item.name} abhaken`}
        className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2 transition",
          item.checked ? "border-success bg-success text-white" : "border-line hover:border-primary")}>
        {item.checked && <Check className="size-4" strokeWidth={3} />}
      </button>
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 py-1 text-left">
        <span className={cn("block truncate text-[15px]", item.checked && "text-muted line-through")}>
          {formatQty(Number(item.quantity), item.unit) && <span className="mr-1.5 text-muted num">{formatQty(Number(item.quantity), item.unit)}</span>}
          {item.name}
        </span>
        {(item.note || who) && (
          <span className="block truncate text-[12px] text-muted">
            {item.note}{item.note && who ? " · " : ""}{who ? `${item.checked ? "abgehakt" : "von"} ${who.name}` : ""}
          </span>
        )}
      </button>
      {price != null && <span className={cn("text-[13px] num", item.actual_price_cents == null && "text-muted")}>{item.actual_price_cents == null && "≈ "}{formatCents(price)}</span>}
      <button type="button" onClick={onRemove} aria-label={`${item.name} entfernen`} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-field hover:text-danger"><X className="size-4" /></button>
    </motion.div>
  );
}

function QuickAdd({ listId, products, openItems, onAdded }: { listId: string; products: Product[]; openItems: Item[]; onAdded: () => void }) {
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);
  const sp = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (sp.get("neu") === "artikel") { ref.current?.focus(); router.replace(path, { scroll: false }); }
  }, [sp, router, path]);

  const onList = new Set(openItems.map((i) => i.name.toLowerCase()));
  const q = text.trim().toLowerCase();
  const suggestions = products.filter((p) => !onList.has(p.name.toLowerCase()) && (q ? p.name.toLowerCase().includes(q) && p.name.toLowerCase() !== q : p.is_favorite)).slice(0, q ? 6 : 10);

  const submit = (value: string) => {
    if (!value.trim()) return;
    start(async () => {
      const r = await addItems(listId, value);
      if (!r.ok) return void toast.error(r.error);
      setText("");
      ref.current?.focus();
      onAdded();
    });
  };
  return (
    <div className="sticky top-14 z-10 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur lg:top-16 lg:mx-0 lg:px-0">
      <form onSubmit={(e) => { e.preventDefault(); submit(text); }} className="flex gap-2">
        <label htmlFor="quick-add" className="sr-only">Artikel hinzufügen</label>
        <Input ref={ref} id="quick-add" value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. 2 kg Äpfel, Milch, Brot" autoComplete="off" enterKeyHint="done" className="flex-1" maxLength={500} />
        <Button type="submit" size="icon" disabled={pending || !text.trim()} aria-label="Hinzufügen">{pending ? <Loader2 className="animate-spin" /> : <Plus />}</Button>
      </form>
      {suggestions.length > 0 && (
        <div className="mt-2 flex gap-1.5 overflow-x-auto [scrollbar-width:none]" aria-label={q ? "Vorschläge" : "Favoriten"}>
          {suggestions.map((p) => (
            <button key={p.id} type="button" onClick={() => submit(p.name)} disabled={pending}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-card px-3 py-1.5 text-[13px] shadow-soft hover:bg-field">
              {p.is_favorite && <Star className="size-3 fill-warning text-warning" />}{p.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function EditItemDialog({ item, onClose, products }: { item: Item; onClose: () => void; products: Product[] }) {
  const prod = products.find((p) => p.id === item.product_id);
  const [fav, setFav] = useState(prod?.is_favorite ?? false);
  const [, start] = useTransition();
  return (
    <ControlledFormDialog title="Artikel bearbeiten" action={saveItem} onClose={onClose}>
      {(s) => (
        <>
          <input type="hidden" name="id" value={item.id} />
          <Field label="Name" htmlFor="in" error={fieldError(s, "name")}><Input id="in" name="name" defaultValue={item.name} required /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Menge" htmlFor="iq" error={fieldError(s, "quantity")}><Input id="iq" name="quantity" inputMode="decimal" className="num" defaultValue={String(Number(item.quantity)).replace(".", ",")} /></Field>
            <Field label="Einheit" htmlFor="iu"><Input id="iu" name="unit" defaultValue={item.unit ?? ""} placeholder="kg, l, Stk." /></Field>
            <Field label="Preis" htmlFor="ip" hint={item.est_price_cents ? `zuletzt ${formatCents(item.est_price_cents)}` : undefined}><Input id="ip" name="price" inputMode="decimal" className="num" defaultValue={centsToInput(item.actual_price_cents)} placeholder="0,00" /></Field>
          </div>
          <Field label="Abteilung" htmlFor="ic" hint="Wird für dieses Produkt gemerkt.">
            <Select id="ic" name="category" defaultValue={item.category}>{SHOP_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</Select>
          </Field>
          <Field label="Notiz" htmlFor="ino"><Textarea id="ino" name="note" rows={2} defaultValue={item.note ?? ""} placeholder="z. B. Bio, die große Packung" /></Field>
          {prod && (
            <button type="button" className="flex items-center gap-2 text-[14px]" aria-pressed={fav}
              onClick={() => { setFav(!fav); start(async () => { const r = await toggleFavorite(prod.id, !fav); if (!r.ok) { setFav(fav); toast.error(r.error); } }); }}>
              <Star className={cn("size-4", fav ? "fill-warning text-warning" : "text-muted")} /> {fav ? "Favorit" : "Als Favorit merken"}
            </button>
          )}
          <SubmitButton className="w-full">Speichern</SubmitButton>
        </>
      )}
    </ControlledFormDialog>
  );
}

function CompleteDialog({ idemKey, listId, store, count, suggested, accounts, preferShared, onClose, onDone }: {
  idemKey: string; listId: string; store: string | null; count: number; suggested: number;
  accounts: { id: string; name: string; shared: boolean }[]; preferShared: boolean; onClose: () => void; onDone: () => void;
}) {
  const [total, setTotal] = useState(suggested ? centsToInput(suggested) : "");
  const [shop, setShop] = useState(store ?? "");
  const [account, setAccount] = useState((preferShared ? accounts.find((a) => a.shared) : accounts.find((a) => !a.shared))?.id ?? accounts[0]?.id ?? "");
  const [restock, setRestock] = useState(true);
  const [pending, start] = useTransition();
  const submitted = useRef(false);
  const submit = () => {
    if (submitted.current) return; // Doppelklick-Schutz zusätzlich zum Idempotenzschlüssel
    submitted.current = true;
    start(async () => {
      const r = await completeShopping({ list_id: listId, total, account_id: account || undefined, store: shop, key: idemKey, restock });
      submitted.current = false;
      if (!r.ok) return void toast.error(r.error);
      toast.success(r.message ?? "Erledigt.");
      onDone();
    });
  };
  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent title="Einkauf abschließen" description={`${count} Artikel im Korb. Die Ausgabe wird genau einmal gebucht.`}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bezahlt" htmlFor="ct" hint={suggested ? `Schätzung ${formatCents(suggested)}` : "leer = ohne Betrag"}><Input id="ct" inputMode="decimal" className="num" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0,00" autoFocus /></Field>
            <Field label="Geschäft" htmlFor="cs"><Input id="cs" value={shop} onChange={(e) => setShop(e.target.value)} maxLength={80} /></Field>
          </div>
          <Field label="Buchen auf" htmlFor="ca">
            <Select id="ca" value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Nicht als Ausgabe buchen</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
          <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" checked={restock} onChange={(e) => setRestock(e.target.checked)} className="size-4 accent-[var(--primary)]" /> Vorrat automatisch auffüllen</label>
          <Button className="w-full" disabled={pending} onClick={submit}>{pending && <Loader2 className="animate-spin" />} Abschließen</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
