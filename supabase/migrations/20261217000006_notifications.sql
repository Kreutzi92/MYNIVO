-- =====================================================================
-- MYNIVO · Migration 6 · Budget-Warnungen & Erinnerungen
-- =====================================================================

-- Budgetwarnung (75/90/100 %) an alle, die das Budget lesen dürfen.
-- Dedupe pro Budget, Periode und Stufe: jede Warnung genau einmal.
create or replace function public.notify_budget_level(p_budget uuid, p_level int, p_period_key text, p_spent_cents bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  b public.budgets;
  title text;
begin
  if p_level not in (75, 90, 100) then raise exception 'Ungültige Stufe'; end if;
  select * into b from public.budgets where id = p_budget;
  if not found or not private.can_read(b.owner_id, b.household_id, b.visibility, 'budgets', b.id, 2) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  title := case p_level when 100 then 'Budget ausgeschöpft: ' else 'Budget zu ' || p_level || ' % genutzt: ' end || b.name;
  insert into public.notifications (user_id, household_id, type, title, body, link, dedupe_key)
  select u.user_id, b.household_id, 'budget.' || p_level, title,
         'Ausgegeben: ' || to_char(p_spent_cents / 100.0, 'FM999G999G990D00') || ' € von ' || to_char(b.amount_cents / 100.0, 'FM999G999G990D00') || ' €',
         '/finanzen/budgets', 'budget:' || b.id || ':' || left(p_period_key, 20) || ':' || p_level
  from (
    select b.owner_id as user_id where b.household_id is null
    union
    select m.user_id from public.household_members m
    where b.household_id is not null and m.household_id = b.household_id and m.status = 'active'
      and (b.visibility = 'household' and private.role_level(m.role) >= 2
           or m.user_id = b.owner_id
           or b.visibility = 'members' and exists (select 1 from public.resource_shares s
                where s.resource_type = 'budgets' and s.resource_id = b.id and s.user_id = m.user_id))
  ) u
  on conflict (user_id, dedupe_key) do nothing;
end $$;

-- Fällige Erinnerungen (Aufgaben, Dokumente, Wartung, HU) für den Nutzer erzeugen.
-- Wird beim Laden der App idempotent aufgerufen; ein Cron-Job ist optional.
create or replace function public.generate_my_reminders()
returns int language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  n int := 0;
  c int;
begin
  if me is null then return 0; end if;
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select me, 'task.due', 'Aufgabe fällig: ' || t.title, null, '/aufgaben', 'task:' || t.id || ':' || to_char(t.due_at, 'YYYY-MM-DD')
  from public.tasks t
  where t.status <> 'done' and t.due_at is not null and t.due_at < now() + interval '1 day'
    and (t.assignee_id = me or (t.assignee_id is null and t.owner_id = me))
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (user_id, type, title, link, dedupe_key)
  select me, 'document.deadline',
         case when d.cancel_by is not null and d.cancel_by <= current_date + 30 then 'Kündigungsfrist: ' else 'Läuft ab: ' end || d.title,
         '/dokumente', 'doc:' || d.id || ':' || coalesce(d.cancel_by, d.expires_on)
  from public.documents d
  where d.owner_id = me
    and ((d.cancel_by is not null and d.cancel_by between current_date and current_date + 30)
      or (d.expires_on is not null and d.expires_on between current_date and current_date + 30))
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (user_id, type, title, link, dedupe_key)
  select me, 'vehicle.due', 'Fahrzeug: ' || v.name || case when v.hu_due <= current_date + 30 then ' – HU fällig' else ' – Inspektion fällig' end,
         '/fahrzeuge', 'vehicle:' || v.id || ':' || least(v.hu_due, v.service_due)
  from public.vehicles v
  where v.owner_id = me and not v.archived
    and (v.hu_due between current_date - 30 and current_date + 30 or v.service_due between current_date - 30 and current_date + 30)
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (user_id, type, title, link, dedupe_key)
  select me, 'inventory.low', 'Vorrat knapp: ' || i.name, '/einkaufen/vorrat', 'inv:' || i.id || ':' || current_date
  from public.inventory i
  where i.owner_id = me and i.min_quantity is not null and i.quantity < i.min_quantity
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  insert into public.notifications (user_id, type, title, link, dedupe_key)
  select me, 'inventory.expiry', 'Läuft bald ab: ' || i.name, '/einkaufen/vorrat', 'mhd:' || i.id || ':' || i.best_before
  from public.inventory i
  where i.owner_id = me and i.best_before between current_date and current_date + 3
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;
  return n;
end $$;

revoke execute on all functions in schema public from public, anon;
