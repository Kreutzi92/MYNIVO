import { getAppContext, scopeFilter } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { PageHeader, ScopeBadge } from "@/components/shell/page-header";
import { DOC_CATEGORIES, type DocCategory } from "@/lib/documents";
import { DocumentsView, type Doc } from "./client";

export const metadata = { title: "Dokumente" };

export default async function DocumentsPage({ searchParams }: PageProps<"/dokumente">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const cat = typeof sp.kategorie === "string" && (DOC_CATEGORIES as readonly string[]).includes(sp.kategorie) ? (sp.kategorie as DocCategory) : null;
  const ctx = await getAppContext();
  let query = scopeFilter(ctx.supabase.from("documents").select("id, title, category, folder, tags, mime_type, size_bytes, expires_on, cancel_by, note, owner_id, created_at"), ctx);
  if (cat) query = query.eq("category", cat);
  if (q) {
    // Volltext (deutsch, mit Wortstämmen) + Teilwort im Titel + exakter Tag
    const term = q.replace(/["\\(),*%{}]/g, " ").replace(/\s+/g, " ").trim();
    if (term) query = query.or(`search.wfts(german)."${term}",title.ilike."*${term}*",tags.cs.{"${term.toLowerCase()}"}`);
  }
  const { data } = await query.order("created_at", { ascending: false }).limit(500);
  const canUpload = ctx.scope === "me" || ctx.level >= 3;
  return (
    <div>
      <PageHeader title="Dokumente" subtitle={<ScopeBadge scope={ctx.scope} householdName={ctx.household?.household.name} />} />
      {ctx.scope === "family" && ctx.level < 3 ? (
        <p className="rounded-2xl bg-field p-6 text-[14px] text-muted">Haushaltsdokumente sind nur für Erwachsene sichtbar.</p>
      ) : (
        <DocumentsView docs={(data ?? []) as Doc[]} q={q} cat={cat} meId={ctx.user.id} scope={ctx.scope} canUpload={canUpload} today={todayIn(ctx.settings.timezone)} />
      )}
    </div>
  );
}
