-- Ein gemeinsamer Bereich: „Fehlendes einkaufen“ berücksichtigt gemeinsame UND eigene private
-- Essenspläne und Vorräte. Private Zeilen liefert RLS (security invoker) nur der Besitzerin.
create or replace function public.add_missing_ingredients(p_from date, p_to date, p_list uuid, p_household uuid default null)
returns int language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  if not private.can_write_list(p_list) then
    raise exception 'Keine Berechtigung für diese Liste' using errcode = '42501';
  end if;
  with needed as (
    select lower(ri.name) as key, min(ri.name) as name, min(ri.unit) as unit,
           sum(coalesce(ri.quantity, 1) * mp.servings::numeric / nullif(r.servings, 0)) as qty
    from public.meal_plans mp
    join public.recipes r on r.id = mp.recipe_id
    join public.recipe_ingredients ri on ri.recipe_id = r.id
    where mp.plan_date between p_from and p_to
      and (mp.household_id is null and mp.owner_id = (select auth.uid()) or mp.household_id = p_household)
    group by lower(ri.name)
  ), stock as (
    select lower(i.name) as key, sum(i.quantity) as qty from public.inventory i
    where (i.household_id is null and i.owner_id = (select auth.uid()) or i.household_id = p_household)
    group by lower(i.name)
  ), onlist as (
    select lower(si.name) as key from public.shopping_items si where si.list_id = p_list and not si.checked
  ), ins as (
    insert into public.shopping_items (list_id, added_by, name, quantity, unit, category)
    select p_list, (select auth.uid()), n.name, round(greatest(n.qty - coalesce(s.qty, 0), 0.001), 3), n.unit, 'sonstiges'
    from needed n left join stock s on s.key = n.key
    where n.qty > coalesce(s.qty, 0) and n.key not in (select key from onlist)
    returning 1
  )
  select count(*) into n from ins;
  return n;
end $$;
