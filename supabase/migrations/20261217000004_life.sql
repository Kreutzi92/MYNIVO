-- =====================================================================
-- MYNIVO · Migration 4 · Gesundheit, Gewohnheiten, Ziele, Familie,
-- Fahrzeuge, Dokumente, Rezepte, Essensplanung, Notizen, Reisen
-- =====================================================================

-- ---------------------------------------------------------------------
-- Gesundheit: grundsätzlich ausschließlich für den Eigentümer.
-- Keine Haushaltsfreigabe, keine Aggregation über Nutzer hinweg.
-- ---------------------------------------------------------------------
create type public.health_metric as enum (
  'height_cm', 'weight_kg', 'body_fat_pct', 'blood_pressure', 'resting_hr', 'steps',
  'sleep_hours', 'sleep_quality', 'water_ml', 'stress', 'energy', 'activity_min',
  'symptom', 'sick_day'
);

create table public.health_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  metric public.health_metric not null,
  recorded_on date not null default current_date,
  recorded_at timestamptz not null default now(),
  value numeric(10, 2),
  value2 numeric(10, 2),          -- z. B. diastolischer Blutdruck
  activity_type text check (char_length(activity_type) <= 60),
  note text check (char_length(note) <= 1000),
  source text not null default 'manual' check (source in ('manual', 'import')),
  created_at timestamptz not null default now(),
  check (metric in ('symptom', 'sick_day') or value is not null),
  check (metric <> 'blood_pressure' or (value between 50 and 260 and value2 between 30 and 160)),
  check (metric <> 'weight_kg' or value between 1 and 500),
  check (metric <> 'height_cm' or value between 40 and 260),
  check (metric <> 'resting_hr' or value between 20 and 250),
  check (metric not in ('sleep_quality', 'stress', 'energy') or value between 1 and 5)
);
create index health_owner_metric on public.health_entries (owner_id, metric, recorded_on desc);
alter table public.health_entries enable row level security;
create policy health_owner on public.health_entries for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.mood_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null default current_date,
  mood smallint not null check (mood between 1 and 5),
  sleep_quality smallint check (sleep_quality between 1 and 5),
  stress smallint check (stress between 1 and 5),
  energy smallint check (energy between 1 and 5),
  thoughts text check (char_length(thoughts) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, entry_date)
);
alter table public.mood_entries enable row level security;
create policy mood_owner on public.mood_entries for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger mood_touch before update on public.mood_entries
  for each row execute function private.touch_updated_at();

create table public.medications (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  dosage text check (char_length(dosage) <= 80),
  times_of_day time[] not null default '{}',
  start_date date not null default current_date,
  end_date date,
  remind boolean not null default true,
  note text check (char_length(note) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.medications enable row level security;
create policy medications_owner on public.medications for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.medication_logs (
  id uuid primary key default gen_random_uuid(),
  medication_id uuid not null references public.medications (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  taken_at timestamptz not null default now(),
  scheduled_for timestamptz,
  skipped boolean not null default false
);
create index medication_logs_idx on public.medication_logs (medication_id, taken_at desc);
alter table public.medication_logs enable row level security;
create policy medication_logs_owner on public.medication_logs for all to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid())
              and exists (select 1 from public.medications m where m.id = medication_id and m.owner_id = (select auth.uid())));

-- ---------------------------------------------------------------------
-- Gewohnheiten
-- ---------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  icon text not null default 'check',
  color text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly', 'monthly')),
  target_per_period smallint not null default 1 check (target_per_period between 1 and 100),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('habits', 1, 1);
insert into private.shareable_tables values ('habits');

create table public.habit_entries (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  entry_date date not null default current_date,
  count smallint not null default 1 check (count between 0 and 100),
  unique (habit_id, user_id, entry_date)
);
alter table public.habit_entries enable row level security;
create policy habit_entries_select on public.habit_entries for select to authenticated
  using (exists (select 1 from public.habits h where h.id = habit_id));
create policy habit_entries_write on public.habit_entries for all to authenticated
  using (user_id = (select auth.uid()) and exists (select 1 from public.habits h where h.id = habit_id))
  with check (user_id = (select auth.uid()) and exists (select 1 from public.habits h where h.id = habit_id));

-- ---------------------------------------------------------------------
-- Ziele
-- ---------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  category text not null default 'personal' check (category in ('health', 'finance', 'family', 'career', 'personal', 'other')),
  unit text check (char_length(unit) <= 20),
  start_value numeric(14, 2) not null default 0,
  current_value numeric(14, 2) not null default 0,
  target_value numeric(14, 2) not null,
  start_date date not null default current_date,
  target_date date,
  reminder_at timestamptz,
  status text not null default 'active' check (status in ('active', 'achieved', 'paused', 'abandoned')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_value <> start_value)
);
select private.apply_shareable_rls('goals', 1, 2);
insert into private.shareable_tables values ('goals');

create table public.milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  target_value numeric(14, 2),
  reached_at timestamptz,
  position int not null default 0
);
create table public.goal_updates (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  value numeric(14, 2) not null,
  note text check (char_length(note) <= 500),
  recorded_at timestamptz not null default now()
);
create index goal_updates_idx on public.goal_updates (goal_id, recorded_at);

create or replace function private.can_write_goal(g uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(k.owner_id, k.household_id, k.visibility, 'goals', k.id, 1)
                          and private.can_write(k.owner_id, k.household_id, k.visibility, 2)
                   from public.goals k where k.id = g), false)
$$;
alter table public.milestones enable row level security;
create policy milestones_select on public.milestones for select to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id));
create policy milestones_write on public.milestones for all to authenticated
  using (private.can_write_goal(goal_id)) with check (private.can_write_goal(goal_id));
alter table public.goal_updates enable row level security;
create policy goal_updates_select on public.goal_updates for select to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id));
create policy goal_updates_insert on public.goal_updates for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_write_goal(goal_id));

-- Fortschritt: Verlauf schreibt current_value fort
create or replace function private.apply_goal_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.goals set current_value = new.value,
    status = case when (target_value >= start_value and new.value >= target_value)
                    or (target_value < start_value and new.value <= target_value) then 'achieved' else status end
  where id = new.goal_id;
  update public.milestones m set reached_at = coalesce(m.reached_at, now())
  from public.goals g
  where m.goal_id = new.goal_id and g.id = m.goal_id and m.target_value is not null
    and ((g.target_value >= g.start_value and new.value >= m.target_value)
      or (g.target_value < g.start_value and new.value <= m.target_value));
  return new;
end $$;
create trigger goal_updates_apply after insert on public.goal_updates
  for each row execute function private.apply_goal_update();

-- ---------------------------------------------------------------------
-- Familie: Kinderprofile ohne eigenes Login
-- ---------------------------------------------------------------------
create table public.children (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  linked_user_id uuid references auth.users (id) on delete set null,
  first_name text not null check (char_length(first_name) between 1 and 60),
  birthday date,
  color text not null default '#F59E0B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  institution_type text check (institution_type in ('none', 'daycare', 'kindergarten', 'school')),
  institution_name text check (char_length(institution_name) <= 120),
  class_name text check (char_length(class_name) <= 40),
  allowance_cents bigint check (allowance_cents >= 0),
  allowance_interval text check (allowance_interval in ('weekly', 'monthly')),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index children_hh_idx on public.children (household_id);
alter table public.children enable row level security;
create policy children_select on public.children for select to authenticated
  using (coalesce(private.member_level(household_id), -1) >= 3
         or (linked_user_id = (select auth.uid()) and private.is_member(household_id)));
create policy children_write on public.children for all to authenticated
  using (coalesce(private.member_level(household_id), 0) >= 3)
  with check (coalesce(private.member_level(household_id), 0) >= 3);
create trigger children_touch before update on public.children
  for each row execute function private.touch_updated_at();

alter table public.events add constraint events_child_fk
  foreign key (child_id) references public.children (id) on delete set null;

create or replace function private.can_read_child(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.children k where k.id = c
    and (coalesce(private.member_level(k.household_id), -1) >= 3
         or (k.linked_user_id = (select auth.uid()) and private.is_member(k.household_id))))
$$;
create or replace function private.can_manage_child(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.children k where k.id = c
    and coalesce(private.member_level(k.household_id), 0) >= 3)
$$;

create table public.child_timetable (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts time not null,
  ends time not null,
  subject text not null check (char_length(subject) between 1 and 80),
  room text check (char_length(room) <= 40),
  check (ends > starts)
);
create table public.child_wishlist (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  price_cents bigint check (price_cents >= 0),
  link text check (link ~ '^https://'),
  occasion text check (char_length(occasion) <= 60),
  reserved_by uuid references auth.users (id) on delete set null,
  fulfilled boolean not null default false,
  created_at timestamptz not null default now()
);
-- Taschengeld/Belohnungen als Buchungsjournal
create table public.child_ledger (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  kind text not null check (kind in ('allowance', 'reward', 'spend', 'savings')),
  amount_cents bigint not null default 0,
  points int not null default 0,
  reason text check (char_length(reason) <= 200),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index child_ledger_idx on public.child_ledger (child_id, created_at desc);

do $$
declare t text;
begin
  foreach t in array array['child_timetable', 'child_wishlist', 'child_ledger'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (private.can_read_child(child_id))', t || '_select', t);
    execute format('create policy %I on public.%I for all to authenticated using (private.can_manage_child(child_id)) with check (private.can_manage_child(child_id))', t || '_manage', t);
  end loop;
end $$;

-- Reisen / Urlaubsplanung
create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 120),
  destination text check (char_length(destination) <= 120),
  starts_on date not null,
  ends_on date not null,
  budget_cents bigint check (budget_cents >= 0),
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
select private.apply_shareable_rls('trips', 0, 3);
insert into private.shareable_tables values ('trips');

-- ---------------------------------------------------------------------
-- Fahrzeuge
-- ---------------------------------------------------------------------
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  make text check (char_length(make) <= 60),
  model text check (char_length(model) <= 60),
  plate text check (char_length(plate) <= 20),
  fuel_type text not null default 'petrol' check (fuel_type in ('petrol', 'diesel', 'electric', 'hybrid', 'plugin_hybrid', 'lpg', 'cng')),
  initial_odometer_km int not null default 0 check (initial_odometer_km >= 0),
  insurance_yearly_cents bigint check (insurance_yearly_cents >= 0),
  tax_yearly_cents bigint check (tax_yearly_cents >= 0),
  hu_due date,
  service_due date,
  service_due_km int,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('vehicles', 2, 3);
insert into private.shareable_tables values ('vehicles');

create table public.fuel_entries (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  filled_on date not null default current_date,
  odometer_km int not null check (odometer_km >= 0),
  liters numeric(8, 2) check (liters > 0),
  kwh numeric(8, 2) check (kwh > 0),
  total_cents bigint not null check (total_cents >= 0),
  full_tank boolean not null default true,
  transaction_id uuid references public.transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  check (liters is not null or kwh is not null)
);
create index fuel_vehicle_idx on public.fuel_entries (vehicle_id, odometer_km);

create table public.maintenance_entries (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  done_on date not null default current_date,
  kind text not null check (kind in ('inspection', 'hu', 'repair', 'tires', 'oil', 'other')),
  odometer_km int check (odometer_km >= 0),
  cost_cents bigint not null default 0 check (cost_cents >= 0),
  note text check (char_length(note) <= 1000),
  next_due date,
  transaction_id uuid references public.transactions (id) on delete set null,
  created_at timestamptz not null default now()
);
create index maintenance_vehicle_idx on public.maintenance_entries (vehicle_id, done_on desc);

create or replace function private.can_write_vehicle(v uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(k.owner_id, k.household_id, k.visibility, 'vehicles', k.id, 2)
                          and private.can_write(k.owner_id, k.household_id, k.visibility, 2)
                   from public.vehicles k where k.id = v), false)
$$;
do $$
declare t text;
begin
  foreach t in array array['fuel_entries', 'maintenance_entries'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (exists (select 1 from public.vehicles v where v.id = vehicle_id))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = (select auth.uid()) and private.can_write_vehicle(vehicle_id))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using (private.can_write_vehicle(vehicle_id)) with check (private.can_write_vehicle(vehicle_id))', t || '_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using (private.can_write_vehicle(vehicle_id))', t || '_delete', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Dokumente (Dateien im privaten Bucket "documents")
-- ---------------------------------------------------------------------
create type public.document_category as enum (
  'contracts', 'invoices', 'insurance', 'authorities', 'taxes', 'work', 'health',
  'vehicles', 'children', 'warranties', 'other'
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 160),
  category public.document_category not null default 'other',
  folder text check (char_length(folder) <= 80),
  tags text[] not null default '{}',
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(pdf|png|jpg|jpeg|webp|heic)$'),
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic')),
  size_bytes bigint not null check (size_bytes between 1 and 26214400),
  expires_on date,
  cancel_by date,
  reminder_at timestamptz,
  note text check (char_length(note) <= 2000),
  search tsvector generated always as (
    to_tsvector('german', coalesce(title, '') || ' ' || coalesce(folder, '') || ' ' || coalesce(note, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('documents', 3, 3);
insert into private.shareable_tables values ('documents');
create index documents_search on public.documents using gin (search);
-- Dateipfad muss mit der Eigentümer-ID beginnen
alter table public.documents add constraint documents_path_owner
  check (split_part(storage_path, '/', 1) = owner_id::text);

alter table public.transactions add constraint transactions_receipt_doc_fk
  foreign key (receipt_document_id) references public.documents (id) on delete set null;
alter table public.shopping_receipts add constraint receipts_doc_fk
  foreign key (document_id) references public.documents (id) on delete set null;

-- ---------------------------------------------------------------------
-- Rezepte & Essensplanung
-- ---------------------------------------------------------------------
create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 160),
  servings smallint not null default 2 check (servings between 1 and 50),
  prep_minutes smallint check (prep_minutes between 0 and 1440),
  instructions text check (char_length(instructions) <= 10000),
  is_favorite boolean not null default false,
  est_cost_cents bigint check (est_cost_cents >= 0),
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('recipes', 0, 2);
insert into private.shareable_tables values ('recipes');

create table public.recipe_ingredients (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  quantity numeric(10, 3),
  unit text check (char_length(unit) <= 20),
  product_id uuid references public.products (id) on delete set null,
  position int not null default 0
);
alter table public.recipe_ingredients enable row level security;
create policy ingredients_select on public.recipe_ingredients for select to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id));
create policy ingredients_write on public.recipe_ingredients for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_id
                 and private.can_write(r.owner_id, r.household_id, r.visibility, 2)))
  with check (exists (select 1 from public.recipes r where r.id = recipe_id
                 and private.can_write(r.owner_id, r.household_id, r.visibility, 2)));

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  plan_date date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  recipe_id uuid references public.recipes (id) on delete set null,
  title text check (char_length(title) <= 160),
  servings smallint not null default 2 check (servings between 1 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (recipe_id is not null or title is not null)
);
select private.apply_shareable_rls('meal_plans', 0, 2);
create index meal_plans_date on public.meal_plans (plan_date);

-- Fehlende Zutaten (abzüglich Vorrat) in eine Einkaufsliste übernehmen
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
      and (p_household is null and mp.household_id is null or mp.household_id = p_household)
    group by lower(ri.name)
  ), stock as (
    select lower(i.name) as key, sum(i.quantity) as qty from public.inventory i
    where (p_household is null and i.household_id is null or i.household_id = p_household)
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

-- ---------------------------------------------------------------------
-- Notizen
-- ---------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null default '' check (char_length(title) <= 200),
  body text not null default '' check (char_length(body) <= 50000),
  pinned boolean not null default false,
  color text check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('notes', 1, 2);
insert into private.shareable_tables values ('notes');

revoke execute on all functions in schema public from public, anon;
