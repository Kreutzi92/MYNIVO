-- =====================================================================
-- MYNIVO · Migration 3 · Einkauf, Vorräte, Kalender, Aufgaben, Haushaltsplan
-- =====================================================================

-- ---------------------------------------------------------------------
-- Einkauf
-- ---------------------------------------------------------------------
create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  store text check (char_length(store) <= 80),
  budget_cents bigint check (budget_cents > 0),
  archived boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('shopping_lists', 1, 1);
insert into private.shareable_tables values ('shopping_lists');

create table public.products (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'sonstiges' check (char_length(category) <= 40),
  default_unit text check (char_length(default_unit) <= 20),
  barcode text check (barcode ~ '^[0-9]{8,14}$'),
  is_favorite boolean not null default false,
  is_recurring boolean not null default false,
  last_price_cents bigint check (last_price_cents >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('products', 1, 1);
create unique index products_name_scope on public.products
  (coalesce(household_id, owner_id), lower(name));

create table public.shopping_receipts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  list_id uuid references public.shopping_lists (id) on delete set null,
  household_id uuid references public.households (id) on delete cascade,
  store text check (char_length(store) <= 80),
  total_cents bigint not null check (total_cents >= 0),
  purchased_at timestamptz not null default now(),
  transaction_id uuid references public.transactions (id) on delete set null,
  idempotency_key text not null check (char_length(idempotency_key) between 8 and 100),
  items jsonb not null default '[]'::jsonb,
  document_id uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, idempotency_key)
);
create index receipts_list_idx on public.shopping_receipts (list_id, purchased_at desc);
create index receipts_hh_idx on public.shopping_receipts (household_id, purchased_at desc);
alter table public.shopping_receipts enable row level security;
create policy receipts_select on public.shopping_receipts for select to authenticated
  using (owner_id = (select auth.uid()) and household_id is null
         or household_id is not null and private.is_member(household_id));
-- Insert ausschließlich über complete_shopping()

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  product_id uuid references public.products (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  quantity numeric(10, 3) not null default 1 check (quantity > 0),
  unit text check (char_length(unit) <= 20),
  category text not null default 'sonstiges' check (char_length(category) <= 40),
  note text check (char_length(note) <= 300),
  est_price_cents bigint check (est_price_cents >= 0),
  actual_price_cents bigint check (actual_price_cents >= 0),
  checked boolean not null default false,
  checked_by uuid references auth.users (id) on delete set null,
  checked_at timestamptz,
  receipt_id uuid references public.shopping_receipts (id) on delete set null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shopping_items_list_idx on public.shopping_items (list_id, checked, position);
create trigger shopping_items_touch before update on public.shopping_items
  for each row execute function private.touch_updated_at();

create or replace function private.can_read_list(l uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(s.owner_id, s.household_id, s.visibility, 'shopping_lists', s.id, 1)
                   from public.shopping_lists s where s.id = l), false)
$$;
create or replace function private.can_write_list(l uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(s.owner_id, s.household_id, s.visibility, 'shopping_lists', s.id, 1)
                          and (s.household_id is null or coalesce(private.member_level(s.household_id), 0) >= 1)
                   from public.shopping_lists s where s.id = l), false)
$$;

alter table public.shopping_items enable row level security;
create policy items_select on public.shopping_items for select to authenticated
  using (private.can_read_list(list_id));
create policy items_insert on public.shopping_items for insert to authenticated
  with check (added_by = (select auth.uid()) and private.can_write_list(list_id));
create policy items_update on public.shopping_items for update to authenticated
  using (private.can_write_list(list_id)) with check (private.can_write_list(list_id));
create policy items_delete on public.shopping_items for delete to authenticated
  using (private.can_write_list(list_id));

create table public.product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store text check (char_length(store) <= 80),
  price_cents bigint not null check (price_cents >= 0),
  observed_on date not null default current_date,
  receipt_id uuid references public.shopping_receipts (id) on delete set null,
  created_at timestamptz not null default now()
);
create index product_prices_idx on public.product_prices (product_id, observed_on desc);
alter table public.product_prices enable row level security;
create policy prices_select on public.product_prices for select to authenticated
  using (exists (select 1 from public.products p where p.id = product_id));
create policy prices_insert on public.product_prices for insert to authenticated
  with check (exists (select 1 from public.products p where p.id = product_id
                      and private.can_write(p.owner_id, p.household_id, p.visibility, 1)));

create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  product_id uuid references public.products (id) on delete set null,
  name text not null check (char_length(name) between 1 and 120),
  quantity numeric(10, 3) not null default 0 check (quantity >= 0),
  unit text check (char_length(unit) <= 20),
  min_quantity numeric(10, 3) check (min_quantity >= 0),
  best_before date,
  location text check (char_length(location) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('inventory', 1, 1);

-- Einkauf abschließen: idempotent. Ein wiederholter Aufruf mit gleichem
-- Schlüssel (Doppelklick, Netzabbruch, Retry) erzeugt KEINE zweite Buchung.
create or replace function public.complete_shopping(
  p_list uuid, p_total_cents bigint, p_idempotency_key text,
  p_account uuid default null, p_store text default null,
  p_category uuid default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  lst public.shopping_lists;
  rid uuid;
  tx uuid;
  cat uuid := p_category;
  snapshot jsonb;
begin
  if me is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  if p_total_cents < 0 then raise exception 'Betrag ungültig'; end if;

  -- bereits verarbeitet?
  select id into rid from public.shopping_receipts where owner_id = me and idempotency_key = p_idempotency_key;
  if rid is not null then return rid; end if;

  select * into lst from public.shopping_lists where id = p_list;
  if not found or not private.can_write_list(p_list) then
    raise exception 'Keine Berechtigung für diese Liste' using errcode = '42501';
  end if;
  -- Serialisierung parallel laufender Abschlüsse derselben Liste
  perform pg_advisory_xact_lock(hashtext('complete_shopping:' || p_list::text));
  select id into rid from public.shopping_receipts where owner_id = me and idempotency_key = p_idempotency_key;
  if rid is not null then return rid; end if;

  select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'unit', i.unit,
                                               'price_cents', i.actual_price_cents, 'product_id', i.product_id)), '[]'::jsonb)
    into snapshot
  from public.shopping_items i where i.list_id = p_list and i.checked and i.receipt_id is null;

  if p_account is not null and p_total_cents > 0 then
    if cat is null then
      select id into cat from public.transaction_categories where is_system and slug = 'groceries';
    end if;
    insert into public.transactions (owner_id, account_id, kind, amount_cents, description, counterparty,
                                     category_id, source, idempotency_key)
    values (me, p_account, 'expense', -p_total_cents,
            'Einkauf ' || coalesce(nullif(p_store, ''), lst.store, lst.name), coalesce(p_store, lst.store),
            cat, 'shopping', 'shopping:' || p_idempotency_key)
    returning id into tx;
  end if;

  insert into public.shopping_receipts (owner_id, list_id, household_id, store, total_cents, transaction_id, idempotency_key, items)
  values (me, p_list, lst.household_id, coalesce(p_store, lst.store), p_total_cents, tx, p_idempotency_key, snapshot)
  returning id into rid;

  -- Preisverlauf aus eigenen Einkaufsdaten
  insert into public.product_prices (product_id, store, price_cents, receipt_id)
  select i.product_id, coalesce(p_store, lst.store), i.actual_price_cents, rid
  from public.shopping_items i
  where i.list_id = p_list and i.checked and i.receipt_id is null
    and i.product_id is not null and i.actual_price_cents is not null;

  -- Abgehakte Artikel dem Beleg zuordnen und von der Liste entfernen
  update public.shopping_items set receipt_id = rid
  where list_id = p_list and checked and receipt_id is null;
  delete from public.shopping_items where list_id = p_list and receipt_id = rid;

  if lst.household_id is not null then
    perform private.audit(lst.household_id, 'shopping.complete', 'shopping_receipts', rid);
  end if;
  return rid;
end $$;

-- Receipt-Insert innerhalb von complete_shopping (security invoker)
create policy receipts_insert on public.shopping_receipts for insert to authenticated
  with check (owner_id = (select auth.uid())
              and (list_id is null or private.can_write_list(list_id)));

-- ---------------------------------------------------------------------
-- Kalender
-- ---------------------------------------------------------------------
create type public.event_category as enum (
  'appointment', 'doctor', 'kids', 'work', 'shift', 'vacation', 'birthday', 'family', 'couple', 'other'
);

create table public.calendars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 60),
  color text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('calendars', 0, 2);
insert into private.shareable_tables values ('calendars');

create table public.events (
  id uuid primary key default gen_random_uuid(),
  calendar_id uuid not null references public.calendars (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 4000),
  location text check (char_length(location) <= 200),
  category public.event_category not null default 'appointment',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  all_day boolean not null default false,
  rrule text check (rrule ~ '^(FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY))(;[A-Z]+=[A-Z0-9,+-]+)*$'),
  exdates date[] not null default '{}',
  attendee_ids uuid[] not null default '{}',
  child_id uuid,
  reminder_minutes int[] not null default '{}',
  show_busy_in_household uuid references public.households (id) on delete set null,
  ics_uid text check (char_length(ics_uid) <= 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at >= starts_at)
);
create index events_calendar_time on public.events (calendar_id, starts_at);
create index events_busy on public.events (show_busy_in_household, starts_at) where show_busy_in_household is not null;
create unique index events_ics_uid on public.events (calendar_id, ics_uid) where ics_uid is not null;
create trigger events_touch before update on public.events
  for each row execute function private.touch_updated_at();

create or replace function private.can_read_calendar(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(k.owner_id, k.household_id, k.visibility, 'calendars', k.id, 0)
                   from public.calendars k where k.id = c), false)
$$;
create or replace function private.can_write_calendar(c uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(k.owner_id, k.household_id, k.visibility, 'calendars', k.id, 0)
                          and (k.household_id is null and k.owner_id = (select auth.uid())
                               or k.household_id is not null and coalesce(private.member_level(k.household_id), 0) >= 2)
                   from public.calendars k where k.id = c), false)
$$;

alter table public.events enable row level security;
create policy events_select on public.events for select to authenticated
  using (private.can_read_calendar(calendar_id));
create policy events_insert on public.events for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.can_write_calendar(calendar_id)
              and (show_busy_in_household is null or private.is_member(show_busy_in_household)));
create policy events_update on public.events for update to authenticated
  using (private.can_write_calendar(calendar_id))
  with check (private.can_write_calendar(calendar_id)
              and (show_busy_in_household is null or private.is_member(show_busy_in_household)));
create policy events_delete on public.events for delete to authenticated
  using (private.can_write_calendar(calendar_id));

-- "Beschäftigt"-Zeiten privater Termine: ausschließlich Zeitfenster,
-- keine Titel, Orte oder Beschreibungen.
create or replace function public.household_busy_slots(p_household uuid, p_from timestamptz, p_to timestamptz)
returns table (event_id uuid, user_id uuid, starts_at timestamptz, ends_at timestamptz,
               all_day boolean, rrule text, exdates date[])
language sql stable security definer set search_path = '' as $$
  select e.id, e.owner_id, e.starts_at, e.ends_at, e.all_day, e.rrule, e.exdates
  from public.events e
  join public.calendars c on c.id = e.calendar_id
  where private.is_member(p_household)
    and e.show_busy_in_household = p_household
    and c.household_id is null
    and private.is_active_member_of(p_household, e.owner_id)
    and e.owner_id <> (select auth.uid())
    and (e.rrule is not null or (e.starts_at < p_to and e.ends_at > p_from))
$$;

-- ---------------------------------------------------------------------
-- Aufgaben
-- ---------------------------------------------------------------------
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.task_status as enum ('open', 'in_progress', 'done');

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 4000),
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'open',
  due_at timestamptz,
  reminder_at timestamptz,
  assignee_id uuid references auth.users (id) on delete set null,
  rrule text check (rrule ~ '^(FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY))(;[A-Z]+=[A-Z0-9,+-]+)*$'),
  project text check (char_length(project) <= 80),
  chore_id uuid,
  completed_at timestamptz,
  completed_by uuid references auth.users (id) on delete set null,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (assignee_id is null or household_id is not null or assignee_id = owner_id)
);
select private.apply_shareable_rls('tasks', 0, 1);
insert into private.shareable_tables values ('tasks');
create index tasks_due_idx on public.tasks (due_at) where status <> 'done';
create index tasks_assignee_idx on public.tasks (assignee_id) where status <> 'done';

-- Zugewiesene Person muss aktives Mitglied sein
create or replace function private.check_task_assignee()
returns trigger language plpgsql as $$
begin
  if new.assignee_id is not null and new.household_id is not null
     and not private.is_active_member_of(new.household_id, new.assignee_id) then
    raise exception 'Zugewiesene Person ist kein Mitglied';
  end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then
    new.completed_at := now();
    new.completed_by := (select auth.uid());
  elsif new.status <> 'done' then
    new.completed_at := null;
    new.completed_by := null;
  end if;
  return new;
end $$;
create trigger tasks_assignee_check before insert or update on public.tasks
  for each row execute function private.check_task_assignee();

create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create index subtasks_task_idx on public.subtasks (task_id, position);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks (id) on delete cascade,
  author_id uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index task_comments_idx on public.task_comments (task_id, created_at);

create or replace function private.can_write_task(t uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(k.owner_id, k.household_id, k.visibility, 'tasks', k.id, 0)
                          and (private.can_write(k.owner_id, k.household_id, k.visibility, 1)
                               or k.assignee_id = (select auth.uid()))
                   from public.tasks k where k.id = t), false)
$$;

alter table public.subtasks enable row level security;
create policy subtasks_select on public.subtasks for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
create policy subtasks_write on public.subtasks for all to authenticated
  using (private.can_write_task(task_id)) with check (private.can_write_task(task_id));

alter table public.task_comments enable row level security;
create policy comments_select on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id));
create policy comments_insert on public.task_comments for insert to authenticated
  with check (author_id = (select auth.uid()) and exists (select 1 from public.tasks t where t.id = task_id));
create policy comments_delete on public.task_comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- Kinder dürfen ihnen zugewiesene Haushaltsaufgaben abhaken
create policy tasks_assignee_update on public.tasks for update to authenticated
  using (assignee_id = (select auth.uid()) and household_id is not null and private.is_member(household_id))
  with check (assignee_id = (select auth.uid()) and household_id is not null and private.is_member(household_id));

-- ---------------------------------------------------------------------
-- Haushaltsplan mit Rotation
-- ---------------------------------------------------------------------
create type public.chore_category as enum (
  'cleaning', 'laundry', 'trash', 'bathroom', 'kitchen', 'shopping', 'childcare', 'custom'
);

create table public.household_chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  category public.chore_category not null default 'custom',
  frequency_days smallint not null default 7 check (frequency_days between 1 and 365),
  rotation_member_ids uuid[] not null default '{}',
  rotation_index int not null default 0,
  next_due date not null default current_date,
  points smallint not null default 1 check (points between 0 and 100),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index chores_hh_idx on public.household_chores (household_id);
alter table public.household_chores enable row level security;
create policy chores_select on public.household_chores for select to authenticated
  using (private.is_member(household_id));
create policy chores_write on public.household_chores for all to authenticated
  using (coalesce(private.member_level(household_id), 0) >= 3)
  with check (coalesce(private.member_level(household_id), 0) >= 3);

alter table public.tasks add constraint tasks_chore_fk
  foreign key (chore_id) references public.household_chores (id) on delete set null;

-- Erzeugt die nächste fällige Aufgabe und rotiert zum nächsten Mitglied
create or replace function public.rotate_chore(p_chore uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  c public.household_chores;
  members uuid[];
  assignee uuid;
  t uuid;
  n int;
begin
  select * into c from public.household_chores where id = p_chore for update;
  if not found or not private.is_member(c.household_id) then
    raise exception 'Keine Berechtigung' using errcode = '42501';
  end if;
  -- nur aktuell aktive Mitglieder rotieren
  select array_agg(u order by ord) into members
  from unnest(c.rotation_member_ids) with ordinality as x(u, ord)
  where private.is_active_member_of(c.household_id, u);
  n := coalesce(array_length(members, 1), 0);
  if n > 0 then
    assignee := members[(c.rotation_index % n) + 1];
  end if;
  insert into public.tasks (owner_id, household_id, visibility, title, due_at, assignee_id, chore_id, priority)
  values (coalesce((select auth.uid()), c.created_by), c.household_id, 'household', c.name,
          (c.next_due::timestamp + time '18:00') at time zone 'Europe/Berlin', assignee, c.id, 'medium')
  returning id into t;
  update public.household_chores
    set rotation_index = case when n > 0 then (rotation_index + 1) % n else 0 end,
        next_due = next_due + frequency_days
    where id = p_chore;
  if assignee is not null and assignee <> (select auth.uid()) then
    insert into public.notifications (user_id, household_id, type, title, body, link)
    values (assignee, c.household_id, 'chore.assigned', 'Neue Haushaltsaufgabe', c.name, '/aufgaben');
  end if;
  return t;
end $$;

revoke execute on all functions in schema public from public, anon;
