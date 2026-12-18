-- =====================================================================
-- MYNIVO · Migration 17 · Push-Benachrichtigungen & Familienaktivität
--
-- 1. push_subscriptions: ein Eintrag pro Gerät/Browser (Web Push).
-- 2. Aktivitäts-Trigger: trägt jemand etwas Gemeinsames ein (Termin,
--    Aufgabe, Einkauf, Buchung, Dokument), bekommen die anderen
--    Mitglieder eine Benachrichtigung – gebündelt, nie an sich selbst.
-- 3. Jede neue Benachrichtigung stößt per pg_net den Push-Versand an
--    (Next.js-Route /api/push/dispatch). Adresse und Geheimnis liegen
--    in Supabase Vault, nicht im Code. Ohne Vault-Einträge: kein Push,
--    die Glocke funktioniert trotzdem.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Geräte
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  failures int not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_subscriptions_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));
-- Insert/Update nur über register_push_subscription (Gerätewechsel zwischen Nutzern)

-- Ein Browser = ein Endpoint. Meldet sich auf demselben Gerät jemand anderes an,
-- wandert das Abo zu dieser Person – sonst bekäme die vorige Person deren Pushes.
create or replace function public.register_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (me, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = me, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, failures = 0;
end $$;
revoke all on function public.register_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.register_push_subscription(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Einstellungen: Aktivitäten haben eigene Schalter (act_*)
create or replace function private.notification_pref_key(t text)
returns text language sql immutable set search_path = '' as $$
  select case split_part(t, '.', 1)
    when 'activity' then 'act_' || split_part(t, '.', 2)
    when 'budget' then 'budget'
    when 'task' then 'tasks' when 'chore' then 'tasks'
    when 'event' then 'events'
    when 'household' then 'household' when 'member' then 'household' when 'shopping' then 'household' when 'inventory' then 'household'
    when 'health' then 'health' when 'medication' then 'health'
    when 'document' then 'documents' when 'contract' then 'documents'
    when 'vehicle' then 'vehicles'
    else null end;
$$;

-- Benachrichtigt alle aktiven Mitglieder außer der handelnden Person.
-- Gebündelt über dedupe_key: pro Schlüssel höchstens eine Nachricht.
create or replace function private.notify_activity(
  hh uuid, ntype text, ntitle text, nbody text, nlink text, ndedupe text, min_level int default 1
) returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null or hh is null then return; end if; -- Systemvorgänge (Seeds, Jobs) lösen nichts aus
  insert into public.notifications (user_id, household_id, type, title, body, link, dedupe_key)
  select m.user_id, hh, ntype, left(ntitle, 200), left(nbody, 1000), nlink, ndedupe
  from public.household_members m
  where m.household_id = hh and m.status = 'active' and m.user_id <> actor
    and private.role_level(m.role) >= min_level
  on conflict (user_id, dedupe_key) do nothing;
end $$;

create or replace function private.actor_name()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(trim(p.first_name), ''), 'Jemand') from public.profiles p where p.id = (select auth.uid());
$$;

-- Halbstunden-Fenster für Bündelung (z. B. 10 Artikel auf die Einkaufsliste = 1 Push)
create or replace function private.bundle_slot()
returns text language sql stable set search_path = '' as $$
  select to_char(date_trunc('hour', now()) + floor(extract(minute from now()) / 30) * interval '30 minutes', 'YYYYMMDDHH24MI');
$$;

-- Termine im gemeinsamen Kalender
create or replace function private.activity_event()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cal public.calendars; tz text;
begin
  select * into cal from public.calendars where id = new.calendar_id;
  if cal.household_id is null or cal.visibility <> 'household' then return null; end if;
  select s.timezone into tz from public.user_settings s where s.user_id = (select auth.uid());
  tz := coalesce(tz, 'Europe/Berlin');
  perform private.notify_activity(cal.household_id, 'activity.events',
    coalesce(private.actor_name(), 'Jemand') || ' hat einen Termin eingetragen',
    new.title || ' · ' || to_char(new.starts_at at time zone tz, case when new.all_day then 'DD.MM.' else 'DD.MM., HH24:MI "Uhr"' end),
    '/kalender?ansicht=tag&datum=' || to_char(new.starts_at at time zone tz, 'YYYY-MM-DD'),
    'activity:event:' || new.id, 1);
  return null;
end $$;
drop trigger if exists events_activity on public.events;
create trigger events_activity after insert on public.events
  for each row execute function private.activity_event();

-- Aufgaben: neue gemeinsame Aufgabe an alle, Zuweisung gezielt an die Person
create or replace function private.activity_task()
returns trigger language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid()); who text := coalesce(private.actor_name(), 'Jemand');
begin
  if actor is null or new.household_id is null then return null; end if;
  if new.assignee_id is not null and new.assignee_id <> actor and new.chore_id is null -- Hausarbeiten melden sich selbst (chore.assigned)
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id) then
    insert into public.notifications (user_id, household_id, type, title, body, link, dedupe_key)
    select new.assignee_id, new.household_id, 'task.assigned', who || ' hat dir eine Aufgabe gegeben', left(new.title, 1000), '/aufgaben',
           'activity:task:' || new.id || ':' || new.assignee_id
    where exists (select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.assignee_id and m.status = 'active')
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  if tg_op = 'INSERT' and new.visibility = 'household' and new.chore_id is null then
    -- Zugewiesene Person hat oben schon eine eigene Nachricht (anderer Schlüssel): hier auslassen
    insert into public.notifications (user_id, household_id, type, title, body, link, dedupe_key)
    select m.user_id, new.household_id, 'activity.tasks', who || ' hat eine Aufgabe angelegt', left(new.title, 1000), '/aufgaben', 'activity:task:' || new.id
    from public.household_members m
    where m.household_id = new.household_id and m.status = 'active' and m.user_id <> actor
      and m.user_id is distinct from new.assignee_id and private.role_level(m.role) >= 1
    on conflict (user_id, dedupe_key) do nothing;
  end if;
  return null;
end $$;
drop trigger if exists tasks_activity on public.tasks;
create trigger tasks_activity after insert or update of assignee_id on public.tasks
  for each row execute function private.activity_task();

-- Einkaufsliste: gebündelt pro Liste, Person und halber Stunde
create or replace function private.activity_shopping()
returns trigger language plpgsql security definer set search_path = '' as $$
declare l public.shopping_lists;
begin
  select * into l from public.shopping_lists where id = new.list_id;
  if l.household_id is null or l.visibility <> 'household' then return null; end if;
  perform private.notify_activity(l.household_id, 'activity.shopping',
    coalesce(private.actor_name(), 'Jemand') || ' ergänzt „' || l.name || '“',
    new.name || ' – und ggf. weitere Artikel', '/einkaufen/' || l.id,
    'activity:shopping:' || l.id || ':' || (select auth.uid()) || ':' || private.bundle_slot(), 1);
  return null;
end $$;
drop trigger if exists shopping_items_activity on public.shopping_items;
create trigger shopping_items_activity after insert on public.shopping_items
  for each row execute function private.activity_shopping();

-- Buchungen auf gemeinsamen Konten (nur Erwachsene sehen Finanzen)
create or replace function private.activity_transaction()
returns trigger language plpgsql security definer set search_path = '' as $$
declare a public.accounts;
begin
  if new.kind not in ('expense', 'income') or new.source in ('recurring', 'csv') then return null; end if;
  select * into a from public.accounts where id = new.account_id;
  if a.household_id is null or a.visibility <> 'household' then return null; end if;
  perform private.notify_activity(a.household_id, 'activity.finance',
    coalesce(private.actor_name(), 'Jemand') || case when new.kind = 'expense' then ' hat eine Ausgabe gebucht' else ' hat eine Einnahme gebucht' end,
    to_char(abs(new.amount_cents) / 100.0, 'FM999G999G990D00') || ' €' || coalesce(' · ' || nullif(new.description, ''), '') || ' · ' || a.name,
    '/finanzen/buchungen', 'activity:tx:' || new.id, 3);
  return null;
end $$;
drop trigger if exists transactions_activity on public.transactions;
create trigger transactions_activity after insert on public.transactions
  for each row execute function private.activity_transaction();

-- Gemeinsame Dokumente
create or replace function private.activity_document()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.household_id is null or new.visibility <> 'household' then return null; end if;
  perform private.notify_activity(new.household_id, 'activity.documents',
    coalesce(private.actor_name(), 'Jemand') || ' hat ein Dokument abgelegt', new.title, '/dokumente', 'activity:doc:' || new.id, 3);
  return null;
end $$;
drop trigger if exists documents_activity on public.documents;
create trigger documents_activity after insert on public.documents
  for each row execute function private.activity_document();

-- ---------------------------------------------------------------------
-- 3. Push-Versand anstoßen (asynchron, blockiert nie das Speichern)
--    Einrichtung einmalig im SQL-Editor (Werte NICHT committen):
--      select vault.create_secret('https://<app>/api/push/dispatch', 'push_dispatch_url');
--      select vault.create_secret('<langes Zufallsgeheimnis>', 'push_dispatch_secret');
create or replace function private.dispatch_push()
returns trigger language plpgsql security definer set search_path = '' as $$
declare url text; secret text;
begin
  if not exists (select 1 from public.push_subscriptions s where s.user_id = new.user_id) then return null; end if;
  select decrypted_secret into url from vault.decrypted_secrets where name = 'push_dispatch_url';
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_dispatch_secret';
  if url is null or secret is null then return null; end if;
  perform net.http_post(
    url := url,
    body := jsonb_build_object('id', new.id),
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', secret),
    timeout_milliseconds := 5000
  );
  return null;
exception when others then
  return null; -- Push ist Zusatz: Fehler dürfen keine Benachrichtigung verhindern
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function private.dispatch_push();
