import { notFound } from "next/navigation";
import { getAppContext } from "@/lib/server/context";
import { todayIn } from "@/lib/dates";
import { ListView } from "./list-view";

export async function generateMetadata() {
  return { title: "Einkaufsliste" };
}

export default async function ListPage({ params }: PageProps<"/einkaufen/[id]">) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await getAppContext();
  const { data: list } = await ctx.supabase.from("shopping_lists").select("id, name, store, budget_cents, archived, household_id, owner_id").eq("id", id).maybeSingle();
  if (!list) notFound();

  const [{ data: items }, { data: products }, { data: accounts }, dir] = await Promise.all([
    ctx.supabase.from("shopping_items").select("*").eq("list_id", id).order("position").order("created_at"),
    (list.household_id
      ? ctx.supabase.from("products").select("id, name, is_favorite, last_price_cents, category").eq("household_id", list.household_id)
      : ctx.supabase.from("products").select("id, name, is_favorite, last_price_cents, category").is("household_id", null).eq("owner_id", ctx.user.id))
      .order("is_favorite", { ascending: false }).order("updated_at", { ascending: false }).limit(60),
    ctx.supabase.from("accounts").select("id, name, household_id").eq("archived", false).order("name"),
    list.household_id ? ctx.supabase.rpc("household_directory", { p_household: list.household_id }) : Promise.resolve({ data: null }),
  ]);

  // Buchbare Konten: eigene private + Haushaltskonten dieses Haushalts (nur ab Rolle „Erwachsen“ sichtbar per RLS)
  const bookable = (accounts ?? []).filter((a) => a.household_id === null || a.household_id === list.household_id)
    .map((a) => ({ id: a.id, name: a.household_id ? `${a.name} (Haushalt)` : a.name, shared: !!a.household_id }));
  const people = Object.fromEntries((dir?.data ?? []).map((d) => [d.user_id, { name: d.display_name ?? "Mitglied", color: d.color }]));

  return (
    <ListView
      list={list}
      initialItems={items ?? []}
      products={products ?? []}
      accounts={bookable}
      people={people}
      me={{ id: ctx.user.id, name: ctx.displayName }}
      scope={ctx.scope}
      today={todayIn(ctx.settings.timezone)}
    />
  );
}
