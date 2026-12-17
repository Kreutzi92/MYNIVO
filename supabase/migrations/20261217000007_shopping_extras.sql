-- Letzten Preis eines Produkts aus dem eigenen Preisverlauf pflegen
create or replace function private.product_last_price()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.products set last_price_cents = new.price_cents, updated_at = now()
  where id = new.product_id;
  return new;
end $$;

create trigger product_prices_last after insert on public.product_prices
  for each row execute function private.product_last_price();

-- Vorrat nach dem Einkauf erhöhen (nur Einträge, die der Nutzer schreiben darf)
create or replace function public.restock_from_receipt(p_receipt uuid)
returns int language plpgsql security invoker set search_path = '' as $$
declare
  r public.shopping_receipts;
  n int := 0;
  it jsonb;
begin
  select * into r from public.shopping_receipts where id = p_receipt;
  if not found then raise exception 'Beleg nicht gefunden' using errcode = '42501'; end if;
  for it in select * from jsonb_array_elements(r.items) loop
    if it->>'product_id' is null then continue; end if;
    update public.inventory i
       set quantity = i.quantity + coalesce((it->>'quantity')::numeric, 1), updated_at = now()
     where i.product_id = (it->>'product_id')::uuid
       and (i.household_id is not distinct from r.household_id);
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;
revoke all on function public.restock_from_receipt(uuid) from public, anon;
grant execute on function public.restock_from_receipt(uuid) to authenticated;

