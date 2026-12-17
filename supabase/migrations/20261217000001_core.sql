-- =====================================================================
-- MYNIVO · Migration 1 · Kern: Profile, Einstellungen, Haushalte,
-- Mitgliedschaften, Einladungen, Freigaben, Rollen, Hilfsfunktionen,
-- Audit-Log, Benachrichtigungen, Dashboard, Rate Limiting
-- =====================================================================
-- Sichtbarkeitsmodell (gilt für alle teilbaren Tabellen):
--   visibility = 'private'   -> household_id IS NULL, nur owner_id liest
--   visibility = 'household' -> household_id gesetzt, aktive Mitglieder
--                               mit ausreichender Rollenstufe lesen
--   visibility = 'members'   -> household_id gesetzt, nur owner_id und
--                               Nutzer mit Eintrag in resource_shares
-- Zugriff auf Haushaltsdaten setzt IMMER eine aktuell aktive
-- Mitgliedschaft voraus. Wer entfernt wird oder austritt, verliert
-- sofort jeden Zugriff, auch auf selbst angelegte Haushaltsdaten.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.visibility as enum ('private', 'household', 'members');
create type public.household_type as enum ('single', 'couple', 'family', 'flatshare', 'patchwork');
create type public.member_role as enum ('owner', 'admin', 'adult', 'teen', 'child', 'guest');
create type public.member_status as enum ('active', 'left', 'removed');
create type public.finance_model as enum (
  'shared_pool', 'separate', 'split_50_50', 'income_based',
  'custom_percent', 'fixed_contribution', 'per_bill'
);

-- ---------------------------------------------------------------------
-- updated_at-Trigger
-- ---------------------------------------------------------------------
create or replace function private.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Profile (nur für den Eigentümer direkt lesbar; Mitglieder sehen über
-- household_directory() ausschließlich Name, Farbe und Avatar)
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 80),
  last_name text not null default '' check (char_length(last_name) <= 80),
  display_name text check (char_length(display_name) <= 80),
  avatar_path text check (char_length(avatar_path) <= 300),
  birthday date,
  color text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  locale text not null default 'de-DE',
  currency char(3) not null default 'EUR',
  timezone text not null default 'Europe/Berlin',
  week_start smallint not null default 1 check (week_start between 0 and 6),
  date_format text not null default 'dd.MM.yyyy',
  time_format text not null default '24h' check (time_format in ('24h', '12h')),
  finance_month_start_day smallint not null default 1 check (finance_month_start_day between 1 and 28),
  federal_state char(2) not null default 'NW',
  enabled_modules text[] not null default array[
    'finance','shopping','calendar','tasks','health','goals','habits',
    'family','vehicles','documents','meals','notes','ai'
  ],
  nav_order text[] not null default '{}',
  reduced_motion boolean not null default false,
  active_household_id uuid,
  ai_consent boolean not null default false,
  ai_consent_at timestamptz,
  notification_prefs jsonb not null default '{"budget":true,"tasks":true,"events":true,"household":true,"health":true}'::jsonb,
  onboarding_step smallint not null default 1,
  onboarding_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger user_settings_touch before update on public.user_settings
  for each row execute function private.touch_updated_at();

-- Neuer Auth-Nutzer -> Profil + Einstellungen (ohne erfundene Daten)
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, first_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'first_name', 80), ''));
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- Haushalte & Mitgliedschaften
-- ---------------------------------------------------------------------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  type public.household_type not null default 'family',
  finance_model public.finance_model not null default 'shared_pool',
  currency char(3) not null default 'EUR',
  dashboard_defaults jsonb not null default '[]'::jsonb,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger households_touch before update on public.households
  for each row execute function private.touch_updated_at();

alter table public.user_settings
  add constraint user_settings_active_household_fk
  foreign key (active_household_id) references public.households (id) on delete set null;

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.member_role not null default 'adult',
  status public.member_status not null default 'active',
  color text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- Aufteilungsmodelle: nur vom Mitglied selbst gepflegt,
  -- kein Einkommen/Kontostand nötig
  split_percent numeric(5, 2) check (split_percent between 0 and 100),
  fixed_contribution_cents bigint check (fixed_contribution_cents >= 0),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  unique (household_id, user_id)
);
create index household_members_user_idx on public.household_members (user_id) where status = 'active';
-- Genau ein aktiver Eigentümer pro Haushalt
create unique index household_single_owner on public.household_members (household_id)
  where role = 'owner' and status = 'active';

-- ---------------------------------------------------------------------
-- Rollen- und Zugriffshilfen (SECURITY DEFINER, nicht über API exponiert)
-- Rollenstufen: owner 5, admin 4, adult 3, teen 2, child 1, guest 0
-- ---------------------------------------------------------------------
create or replace function private.role_level(r public.member_role)
returns int language sql immutable as $$
  select case r
    when 'owner' then 5 when 'admin' then 4 when 'adult' then 3
    when 'teen' then 2 when 'child' then 1 else 0 end
$$;

create or replace function private.member_level(hh uuid)
returns int language sql stable security definer set search_path = '' as $$
  select private.role_level(m.role)
  from public.household_members m
  where m.household_id = hh and m.user_id = (select auth.uid()) and m.status = 'active'
$$;

create or replace function private.is_member(hh uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hh and m.user_id = (select auth.uid()) and m.status = 'active'
  )
$$;

create or replace function private.is_active_member_of(hh uuid, uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = hh and m.user_id = uid and m.status = 'active'
  )
$$;

-- Freigaben an ausgewählte Mitglieder
create table public.resource_shares (
  id uuid primary key default gen_random_uuid(),
  resource_type text not null,
  resource_id uuid not null,
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (resource_type, resource_id, user_id)
);
create index resource_shares_lookup on public.resource_shares (resource_type, resource_id, user_id);

create or replace function private.is_shared_with_me(rtype text, rid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.resource_shares s
    where s.resource_type = rtype and s.resource_id = rid and s.user_id = (select auth.uid())
  )
$$;

-- Zentrale Leseprüfung
create or replace function private.can_read(
  owner uuid, hh uuid, vis public.visibility, rtype text, rid uuid, min_level int
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  lvl int;
  me uuid := (select auth.uid());
begin
  if me is null then return false; end if;
  if hh is null then
    return owner = me;
  end if;
  lvl := private.member_level(hh);
  if lvl is null then return false; end if;           -- keine aktive Mitgliedschaft
  if owner = me then return true; end if;
  if vis = 'household' then return lvl >= min_level; end if;
  if vis = 'members' then return private.is_shared_with_me(rtype, rid); end if;
  return false;
end $$;

-- Zentrale Schreibprüfung (Update)
create or replace function private.can_write(
  owner uuid, hh uuid, vis public.visibility, min_level int
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  lvl int;
  me uuid := (select auth.uid());
begin
  if me is null then return false; end if;
  if hh is null then return owner = me; end if;
  lvl := private.member_level(hh);
  if lvl is null then return false; end if;
  if owner = me then return lvl >= least(min_level, 1); end if;
  return vis = 'household' and lvl >= min_level;
end $$;

-- Löschen: Eigentümer des Datensatzes oder Haushaltsadmin (nur bei
-- haushaltsweit sichtbaren Daten)
create or replace function private.can_delete(
  owner uuid, hh uuid, vis public.visibility
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  lvl int;
  me uuid := (select auth.uid());
begin
  if me is null then return false; end if;
  if hh is null then return owner = me; end if;
  lvl := private.member_level(hh);
  if lvl is null then return false; end if;
  if owner = me then return true; end if;
  return vis = 'household' and lvl >= 4;
end $$;

-- Insert: eigener Datensatz; Haushaltsdaten nur mit Mindeststufe
create or replace function private.can_insert(
  owner uuid, hh uuid, min_level int
) returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  lvl int;
begin
  if (select auth.uid()) is null or owner <> (select auth.uid()) then return false; end if;
  if hh is null then return true; end if;
  lvl := private.member_level(hh);
  return lvl is not null and lvl >= min_level;
end $$;

grant execute on all functions in schema private to authenticated, service_role;

-- Generische Policies für teilbare Tabellen anlegen
create or replace function private.apply_shareable_rls(
  tbl text, read_level int, write_level int
) returns void language plpgsql as $$
begin
  execute format('alter table public.%I enable row level security', tbl);
  execute format('alter table public.%I add constraint %I check ((visibility = ''private'') = (household_id is null))',
                 tbl, tbl || '_visibility_scope');
  execute format('create index %I on public.%I (household_id) where household_id is not null', tbl || '_hh_idx', tbl);
  execute format('create index %I on public.%I (owner_id)', tbl || '_owner_idx', tbl);
  execute format($p$create policy %I on public.%I for select to authenticated
    using (private.can_read(owner_id, household_id, visibility, %L, id, %s))$p$,
    tbl || '_select', tbl, tbl, read_level);
  execute format($p$create policy %I on public.%I for insert to authenticated
    with check (private.can_insert(owner_id, household_id, %s))$p$,
    tbl || '_insert', tbl, write_level);
  execute format($p$create policy %I on public.%I for update to authenticated
    using (private.can_read(owner_id, household_id, visibility, %L, id, %s)
           and private.can_write(owner_id, household_id, visibility, %s))
    with check (private.can_write(owner_id, household_id, visibility, %s)
                and (household_id is null or private.is_active_member_of(household_id, owner_id)))$p$,
    tbl || '_update', tbl, tbl, read_level, write_level, write_level);
  execute format($p$create policy %I on public.%I for delete to authenticated
    using (private.can_delete(owner_id, household_id, visibility))$p$,
    tbl || '_delete', tbl);
  -- owner_id darf nachträglich nicht umgeschrieben werden
  execute format('create trigger %I before update on public.%I for each row execute function private.guard_owner()',
                 tbl || '_guard_owner', tbl);
  execute format('create trigger %I before update on public.%I for each row execute function private.touch_updated_at()',
                 tbl || '_touch', tbl);
end $$;

create or replace function private.guard_owner()
returns trigger language plpgsql as $$
begin
  if new.owner_id is distinct from old.owner_id
     and coalesce(current_setting('mynivo.allow_owner_change', true), '') <> 'on' then
    raise exception 'owner_id kann nicht geändert werden' using errcode = '42501';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Policies: Profile, Einstellungen, Haushalte, Mitglieder, Freigaben
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_self_select on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

alter table public.user_settings enable row level security;
create policy settings_self_select on public.user_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy settings_self_update on public.user_settings for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
              and (active_household_id is null or private.is_member(active_household_id)));

alter table public.households enable row level security;
create policy households_member_select on public.households for select to authenticated
  using (private.is_member(id));
create policy households_admin_update on public.households for update to authenticated
  using (private.member_level(id) >= 4) with check (private.member_level(id) >= 4);
-- Insert/Delete ausschließlich über create_household()/delete_household()

alter table public.household_members enable row level security;
create policy members_select on public.household_members for select to authenticated
  using (private.is_member(household_id) or user_id = (select auth.uid()));
-- Mitglieder pflegen Farbe und eigene Aufteilung; Rollen nur über Funktionen
create policy members_self_update on public.household_members for update to authenticated
  using (user_id = (select auth.uid()) and status = 'active')
  with check (user_id = (select auth.uid()) and status = 'active');

create or replace function private.guard_member_update()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('mynivo.member_admin', true), '') = 'on' then
    return new;
  end if;
  if new.role is distinct from old.role or new.status is distinct from old.status
     or new.user_id is distinct from old.user_id or new.household_id is distinct from old.household_id
     or new.joined_at is distinct from old.joined_at or new.left_at is distinct from old.left_at then
    raise exception 'Rolle/Status nur über Verwaltungsfunktionen änderbar' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger members_guard before update on public.household_members
  for each row execute function private.guard_member_update();

alter table public.resource_shares enable row level security;
create policy shares_select on public.resource_shares for select to authenticated
  using (user_id = (select auth.uid()) or created_by = (select auth.uid()));
create policy shares_delete on public.resource_shares for delete to authenticated
  using (created_by = (select auth.uid()) or user_id = (select auth.uid()));
-- Insert nur über share_resource()

-- ---------------------------------------------------------------------
-- Audit-Log (enthält keine Inhalte privater Datensätze)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  household_id uuid references public.households (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_hh_idx on public.audit_logs (household_id, created_at desc);
alter table public.audit_logs enable row level security;
create policy audit_select on public.audit_logs for select to authenticated
  using (actor_id = (select auth.uid())
         or (household_id is not null and private.member_level(household_id) >= 4));

create or replace function private.audit(
  hh uuid, act text, ent text, ent_id uuid, m jsonb default '{}'::jsonb
) returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (household_id, actor_id, action, entity, entity_id, meta)
  values (hh, (select auth.uid()), act, ent, ent_id, coalesce(m, '{}'::jsonb));
$$;

-- ---------------------------------------------------------------------
-- Benachrichtigungen (immer genau ein Empfänger)
-- ---------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  type text not null,
  title text not null check (char_length(title) <= 200),
  body text check (char_length(body) <= 1000),
  link text check (link is null or link ~ '^/'),
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_insert_self on public.notifications for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Benachrichtigung an alle aktiven Mitglieder (ohne Absender) – nur für
-- haushaltsweit sichtbare Ereignisse verwenden
create or replace function private.notify_household(
  hh uuid, ntype text, ntitle text, nbody text, nlink text, min_level int default 0
) returns void language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, household_id, type, title, body, link)
  select m.user_id, hh, ntype, ntitle, nbody, nlink
  from public.household_members m
  where m.household_id = hh and m.status = 'active'
    and m.user_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid)
    and private.role_level(m.role) >= min_level;
$$;

-- ---------------------------------------------------------------------
-- Dashboard-Layouts & Widgets
-- ---------------------------------------------------------------------
create table public.dashboard_layouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  scope text not null check (scope in ('personal', 'household')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope = 'personal') = (household_id is null))
);
create unique index dashboard_layout_unique
  on public.dashboard_layouts (user_id, coalesce(household_id, '00000000-0000-0000-0000-000000000000'::uuid));

create table public.dashboard_widgets (
  id uuid primary key default gen_random_uuid(),
  layout_id uuid not null references public.dashboard_layouts (id) on delete cascade,
  widget_type text not null check (char_length(widget_type) <= 60),
  position int not null default 0,
  size text not null default 'md' check (size in ('sm', 'md', 'lg', 'xl')),
  hidden boolean not null default false,
  config jsonb not null default '{}'::jsonb,
  unique (layout_id, widget_type)
);
create index dashboard_widgets_layout_idx on public.dashboard_widgets (layout_id, position);

alter table public.dashboard_layouts enable row level security;
create policy layouts_all on public.dashboard_layouts for all to authenticated
  using (user_id = (select auth.uid()) and (household_id is null or private.is_member(household_id)))
  with check (user_id = (select auth.uid()) and (household_id is null or private.is_member(household_id)));

alter table public.dashboard_widgets enable row level security;
create policy widgets_all on public.dashboard_widgets for all to authenticated
  using (exists (select 1 from public.dashboard_layouts l where l.id = layout_id))
  with check (exists (select 1 from public.dashboard_layouts l where l.id = layout_id));

-- ---------------------------------------------------------------------
-- Einladungen (Token nur als SHA-256-Hash gespeichert)
-- ---------------------------------------------------------------------
create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  token_hash bytea not null unique,
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  role public.member_role not null default 'adult' check (role <> 'owner'),
  created_by uuid not null references auth.users (id) on delete cascade,
  expires_at timestamptz not null,
  max_uses int not null default 1 check (max_uses between 1 and 20),
  use_count int not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.household_invitations enable row level security;
create policy invitations_admin_select on public.household_invitations for select to authenticated
  using (private.member_level(household_id) >= 4);

-- ---------------------------------------------------------------------
-- Rate Limiting (für Server Actions / RPCs)
-- ---------------------------------------------------------------------
create table private.rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits int not null
);

create or replace function public.check_rate_limit(p_key text, p_max int, p_window_seconds int)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  k text := coalesce((select auth.uid())::text, 'anon') || ':' || left(p_key, 100);
  r record;
begin
  select * into r from private.rate_limits where key = k for update;
  if not found or r.window_start < now() - make_interval(secs => p_window_seconds) then
    insert into private.rate_limits (key, window_start, hits) values (k, now(), 1)
      on conflict (key) do update set window_start = now(), hits = 1;
    return true;
  end if;
  if r.hits >= p_max then return false; end if;
  update private.rate_limits set hits = hits + 1 where key = k;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- Haushaltsfunktionen (RPC)
-- ---------------------------------------------------------------------
create or replace function public.create_household(
  p_name text, p_type public.household_type default 'family',
  p_finance_model public.finance_model default 'shared_pool'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  hh uuid;
begin
  if me is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  if (select count(*) from public.household_members where user_id = me and status = 'active') >= 10 then
    raise exception 'Maximal 10 Haushalte pro Nutzer';
  end if;
  insert into public.households (name, type, finance_model, created_by)
  values (trim(p_name), p_type, p_finance_model, me) returning id into hh;
  insert into public.household_members (household_id, user_id, role)
  values (hh, me, 'owner');
  update public.user_settings set active_household_id = hh where user_id = me;
  perform private.audit(hh, 'household.create', 'households', hh);
  return hh;
end $$;

create or replace function private.random_code()
returns text language plpgsql as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea := extensions.gen_random_bytes(8);
  out text := '';
begin
  for i in 0..7 loop
    out := out || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  return out;
end $$;

create or replace function public.create_invitation(
  p_household uuid, p_role public.member_role default 'adult',
  p_ttl_hours int default 72, p_max_uses int default 1
) returns table (invitation_id uuid, token text, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  lvl int := private.member_level(p_household);
  t text := encode(extensions.gen_random_bytes(32), 'hex');
  c text;
  inv uuid;
  exp timestamptz := now() + make_interval(hours => least(greatest(p_ttl_hours, 1), 336));
begin
  if lvl is null or lvl < 4 then
    raise exception 'Nur Eigentümer oder Administratoren dürfen einladen' using errcode = '42501';
  end if;
  if p_role = 'owner' or private.role_level(p_role) >= lvl and lvl < 5 then
    raise exception 'Diese Rolle darfst du nicht vergeben' using errcode = '42501';
  end if;
  if not public.check_rate_limit('invite:' || p_household, 20, 3600) then
    raise exception 'Zu viele Einladungen – bitte später erneut versuchen';
  end if;
  loop
    c := private.random_code();
    exit when not exists (select 1 from public.household_invitations i where i.code = c);
  end loop;
  insert into public.household_invitations (household_id, token_hash, code, role, created_by, expires_at, max_uses)
  values (p_household, extensions.digest(t, 'sha256'), c, p_role, (select auth.uid()), exp, least(greatest(p_max_uses, 1), 20))
  returning id into inv;
  perform private.audit(p_household, 'invitation.create', 'household_invitations', inv, jsonb_build_object('role', p_role));
  return query select inv, t, c, exp;
end $$;

create or replace function public.revoke_invitation(p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare hh uuid;
begin
  select household_id into hh from public.household_invitations where id = p_invitation;
  if hh is null or coalesce(private.member_level(hh), 0) < 4 then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  update public.household_invitations set revoked_at = now() where id = p_invitation;
  perform private.audit(hh, 'invitation.revoke', 'household_invitations', p_invitation);
end $$;

-- Vorschau einer Einladung (ohne Beitritt), nur Haushaltsname + Rolle
create or replace function public.preview_invitation(p_token text default null, p_code text default null)
returns table (household_name text, role public.member_role, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  if not public.check_rate_limit('invite-preview', 30, 600) then
    raise exception 'Zu viele Versuche – bitte warte einige Minuten';
  end if;
  return query
    select h.name, i.role, i.expires_at
    from public.household_invitations i join public.households h on h.id = i.household_id
    where (p_token is not null and i.token_hash = extensions.digest(p_token, 'sha256')
           or p_code is not null and i.code = upper(trim(p_code)))
      and i.revoked_at is null and i.expires_at > now() and i.use_count < i.max_uses;
end $$;

create or replace function public.accept_invitation(p_token text default null, p_code text default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  inv public.household_invitations;
  existing public.household_members;
begin
  if me is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  if not public.check_rate_limit('invite-accept', 10, 600) then
    raise exception 'Zu viele Versuche – bitte warte einige Minuten';
  end if;
  select * into inv from public.household_invitations i
  where (p_token is not null and i.token_hash = extensions.digest(p_token, 'sha256'))
     or (p_code is not null and i.code = upper(trim(p_code)))
  for update;
  if not found or inv.revoked_at is not null or inv.expires_at <= now() or inv.use_count >= inv.max_uses then
    raise exception 'Einladung ungültig oder abgelaufen' using errcode = 'P0002';
  end if;

  select * into existing from public.household_members
  where household_id = inv.household_id and user_id = me;
  -- Achtung: FOUND vor PERFORM auswerten (PERFORM überschreibt FOUND)
  if existing.id is not null then
    perform set_config('mynivo.member_admin', 'on', true);
    if existing.status = 'active' then
      return inv.household_id;
    end if;
    update public.household_members
      set status = 'active', role = inv.role, left_at = null, joined_at = now()
      where id = existing.id;
  else
    perform set_config('mynivo.member_admin', 'on', true);
    insert into public.household_members (household_id, user_id, role)
    values (inv.household_id, me, inv.role);
  end if;
  perform set_config('mynivo.member_admin', 'off', true);

  update public.household_invitations set use_count = use_count + 1 where id = inv.id;
  update public.user_settings set active_household_id = inv.household_id where user_id = me;
  perform private.audit(inv.household_id, 'member.join', 'household_members', me, jsonb_build_object('role', inv.role));
  perform private.notify_household(inv.household_id, 'member.join', 'Neues Mitglied',
    'Jemand ist eurem Haushalt beigetreten.', '/einstellungen/haushalt');
  return inv.household_id;
end $$;

-- Mitglied entfernen (Admins; Eigentümer kann nicht entfernt werden)
create or replace function public.remove_member(p_household uuid, p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  lvl int := private.member_level(p_household);
  target public.household_members;
begin
  select * into target from public.household_members
  where household_id = p_household and user_id = p_user and status = 'active';
  if not found then raise exception 'Mitglied nicht gefunden'; end if;
  if lvl is null or lvl < 4 or private.role_level(target.role) >= lvl then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  perform set_config('mynivo.member_admin', 'on', true);
  update public.household_members set status = 'removed', left_at = now() where id = target.id;
  perform set_config('mynivo.member_admin', 'off', true);
  delete from public.resource_shares where household_id = p_household and (user_id = p_user or created_by = p_user);
  update public.user_settings set active_household_id = null
    where user_id = p_user and active_household_id = p_household;
  perform private.audit(p_household, 'member.remove', 'household_members', p_user);
end $$;

-- Haushalt verlassen (Eigentümer muss vorher übertragen oder löschen)
create or replace function public.leave_household(p_household uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  m public.household_members;
begin
  select * into m from public.household_members
  where household_id = p_household and user_id = me and status = 'active';
  if not found then raise exception 'Du bist kein Mitglied dieses Haushalts'; end if;
  if m.role = 'owner' then
    raise exception 'Übertrage zuerst die Eigentümerschaft oder lösche den Haushalt';
  end if;
  perform set_config('mynivo.member_admin', 'on', true);
  update public.household_members set status = 'left', left_at = now() where id = m.id;
  perform set_config('mynivo.member_admin', 'off', true);
  delete from public.resource_shares where household_id = p_household and (user_id = me or created_by = me);
  update public.user_settings set active_household_id = null
    where user_id = me and active_household_id = p_household;
  perform private.audit(p_household, 'member.leave', 'household_members', me);
end $$;

create or replace function public.change_member_role(p_household uuid, p_user uuid, p_role public.member_role)
returns void language plpgsql security definer set search_path = '' as $$
declare
  lvl int := private.member_level(p_household);
  target public.household_members;
begin
  if p_role = 'owner' then raise exception 'Nutze transfer_ownership()'; end if;
  select * into target from public.household_members
  where household_id = p_household and user_id = p_user and status = 'active';
  if not found then raise exception 'Mitglied nicht gefunden'; end if;
  if lvl is null or lvl < 4 or private.role_level(target.role) >= lvl
     or (private.role_level(p_role) >= lvl and lvl < 5) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  perform set_config('mynivo.member_admin', 'on', true);
  update public.household_members set role = p_role where id = target.id;
  perform set_config('mynivo.member_admin', 'off', true);
  perform private.audit(p_household, 'member.role', 'household_members', p_user, jsonb_build_object('role', p_role));
end $$;

create or replace function public.transfer_ownership(p_household uuid, p_new_owner uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if coalesce(private.member_level(p_household), 0) < 5 then
    raise exception 'Nur der Eigentümer kann übertragen' using errcode = '42501';
  end if;
  if not private.is_active_member_of(p_household, p_new_owner) or p_new_owner = me then
    raise exception 'Neuer Eigentümer muss aktives Mitglied sein';
  end if;
  perform set_config('mynivo.member_admin', 'on', true);
  update public.household_members set role = 'admin' where household_id = p_household and user_id = me;
  update public.household_members set role = 'owner' where household_id = p_household and user_id = p_new_owner;
  perform set_config('mynivo.member_admin', 'off', true);
  perform private.audit(p_household, 'household.transfer', 'households', p_household, jsonb_build_object('to', p_new_owner));
end $$;

create or replace function public.delete_household(p_household uuid, p_confirm_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare n text;
begin
  if coalesce(private.member_level(p_household), 0) < 5 then
    raise exception 'Nur der Eigentümer kann den Haushalt löschen' using errcode = '42501';
  end if;
  select name into n from public.households where id = p_household;
  if n is distinct from p_confirm_name then
    raise exception 'Bestätigung stimmt nicht mit dem Haushaltsnamen überein';
  end if;
  delete from public.households where id = p_household; -- kaskadiert auf alle Haushaltsdaten
end $$;

-- Mitgliederverzeichnis: nur unkritische Felder
create or replace function public.household_directory(p_household uuid)
returns table (user_id uuid, display_name text, first_name text, avatar_path text,
               color text, role public.member_role, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, coalesce(nullif(p.display_name, ''), p.first_name), p.first_name,
         p.avatar_path, m.color, m.role, m.joined_at
  from public.household_members m join public.profiles p on p.id = m.user_id
  where m.household_id = p_household and m.status = 'active' and private.is_member(p_household)
  order by m.joined_at
$$;

-- Freigabe an ausgewählte Mitglieder (Whitelist teilbarer Tabellen)
create table private.shareable_tables (name text primary key);

create or replace function public.share_resource(p_type text, p_id uuid, p_users uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  rec record;
  u uuid;
begin
  if not exists (select 1 from private.shareable_tables where name = p_type) then
    raise exception 'Typ nicht teilbar';
  end if;
  execute format('select owner_id, household_id, visibility from public.%I where id = $1', p_type)
    into rec using p_id;
  if rec is null or rec.owner_id is distinct from me then
    raise exception 'Nur der Eigentümer kann freigeben' using errcode = '42501';
  end if;
  if rec.visibility <> 'members' or rec.household_id is null then
    raise exception 'Datensatz muss die Sichtbarkeit "Ausgewählte Mitglieder" haben';
  end if;
  delete from public.resource_shares where resource_type = p_type and resource_id = p_id
    and user_id <> all (coalesce(p_users, '{}'));
  foreach u in array coalesce(p_users, '{}') loop
    if u <> me and private.is_active_member_of(rec.household_id, u) then
      insert into public.resource_shares (resource_type, resource_id, household_id, user_id, created_by)
      values (p_type, p_id, rec.household_id, u, me)
      on conflict (resource_type, resource_id, user_id) do nothing;
    end if;
  end loop;
end $$;

-- Sitzungsverwaltung
create or replace function public.my_sessions()
returns table (id uuid, created_at timestamptz, updated_at timestamptz, user_agent text, ip text, aal text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.created_at, s.updated_at, s.user_agent, host(s.ip), s.aal::text
  from auth.sessions s where s.user_id = (select auth.uid())
  order by coalesce(s.updated_at, s.created_at) desc
$$;

create or replace function public.revoke_session(p_session uuid)
returns void language sql security definer set search_path = '' as $$
  delete from auth.sessions where id = p_session and user_id = (select auth.uid());
$$;

-- Ausführungsrechte: nur angemeldete Nutzer
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
alter default privileges in schema public revoke execute on functions from public, anon;
alter default privileges in schema public grant execute on functions to authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public;
alter default privileges in schema private grant execute on functions to authenticated, service_role;
