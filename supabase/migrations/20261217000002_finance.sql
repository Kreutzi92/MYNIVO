-- =====================================================================
-- MYNIVO · Migration 2 · Finanzen
-- Alle Beträge in ganzzahligen Cent (bigint). Vorzeichen: + Zufluss, − Abfluss.
-- Kontostand = Anfangssaldo + Summe gebuchter (posted) Transaktionen.
-- Umbuchungen (kind = 'transfer') zählen nie als Einnahme/Ausgabe.
-- Erwartete Einnahmen liegen in eigener Tabelle und erhöhen nie den Saldo.
-- =====================================================================

create type public.account_type as enum ('checking', 'savings', 'call_money', 'cash', 'credit_card', 'paypal', 'custom');
create type public.tx_kind as enum ('income', 'expense', 'transfer', 'refund');
create type public.tx_status as enum ('pending', 'posted');
create type public.recurrence_freq as enum ('weekly', 'monthly', 'quarterly', 'half_yearly', 'yearly');
create type public.obligation_type as enum (
  'rent', 'electricity', 'gas', 'internet', 'mobile', 'insurance', 'vehicle', 'streaming',
  'membership', 'loan', 'subscription', 'salary', 'child_benefit', 'custom'
);
create type public.budget_period as enum ('weekly', 'monthly', 'yearly', 'custom');
create type public.expected_income_type as enum (
  'salary', 'child_benefit', 'child_supplement', 'tax_refund', 'repayment', 'receivable', 'other'
);
create type public.expected_income_status as enum (
  'planned', 'applied', 'processing', 'confirmed', 'partially_received', 'received', 'rejected', 'overdue'
);

-- ---------------------------------------------------------------------
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  type public.account_type not null default 'checking',
  currency char(3) not null default 'EUR',
  opening_balance_cents bigint not null default 0,
  opening_date date not null default current_date,
  credit_limit_cents bigint check (credit_limit_cents >= 0),
  is_liquid boolean not null default true,  -- zählt für "frei verfügbar"
  color text not null default '#6366F1' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('accounts', 3, 3);
insert into private.shareable_tables values ('accounts');

-- ---------------------------------------------------------------------
create table public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade,      -- null = Systemkategorie
  household_id uuid references public.households (id) on delete cascade,
  parent_id uuid references public.transaction_categories (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  kind text not null check (kind in ('income', 'expense')),
  color text not null default '#70757D' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default 'circle',
  slug text,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  check (is_system or owner_id is not null)
);
create unique index categories_system_slug on public.transaction_categories (slug) where is_system;
create index categories_owner_idx on public.transaction_categories (owner_id);
create index categories_hh_idx on public.transaction_categories (household_id);
alter table public.transaction_categories enable row level security;
create policy categories_select on public.transaction_categories for select to authenticated
  using (is_system or owner_id = (select auth.uid())
         or (household_id is not null and private.is_member(household_id)));
create policy categories_insert on public.transaction_categories for insert to authenticated
  with check (not is_system and owner_id = (select auth.uid())
              and (household_id is null or coalesce(private.member_level(household_id), 0) >= 3));
create policy categories_update on public.transaction_categories for update to authenticated
  using (not is_system and (owner_id = (select auth.uid())
         or (household_id is not null and coalesce(private.member_level(household_id), 0) >= 4)))
  with check (not is_system);
create policy categories_delete on public.transaction_categories for delete to authenticated
  using (not is_system and (owner_id = (select auth.uid())
         or (household_id is not null and coalesce(private.member_level(household_id), 0) >= 4)));

insert into public.transaction_categories (slug, name, kind, color, icon, is_system) values
  ('groceries', 'Lebensmittel', 'expense', '#10B981', 'shopping-basket', true),
  ('drugstore', 'Drogerie', 'expense', '#14B8A6', 'sparkles', true),
  ('clothing', 'Kleidung', 'expense', '#EC4899', 'shirt', true),
  ('leisure', 'Freizeit', 'expense', '#8B5CF6', 'party-popper', true),
  ('mobility', 'Mobilität', 'expense', '#3B82F6', 'car', true),
  ('kids', 'Kinder', 'expense', '#F59E0B', 'baby', true),
  ('household', 'Haushalt', 'expense', '#6366F1', 'home', true),
  ('health', 'Gesundheit', 'expense', '#EF4444', 'heart-pulse', true),
  ('housing', 'Wohnen', 'expense', '#0EA5E9', 'building', true),
  ('utilities', 'Energie & Nebenkosten', 'expense', '#F97316', 'zap', true),
  ('communication', 'Internet & Mobilfunk', 'expense', '#06B6D4', 'wifi', true),
  ('insurance', 'Versicherungen', 'expense', '#64748B', 'shield', true),
  ('subscriptions', 'Abos & Streaming', 'expense', '#A855F7', 'tv', true),
  ('debt', 'Kredite & Schulden', 'expense', '#DC2626', 'landmark', true),
  ('savings', 'Sparen', 'expense', '#22C55E', 'piggy-bank', true),
  ('other_expense', 'Sonstiges', 'expense', '#70757D', 'circle', true),
  ('salary', 'Gehalt', 'income', '#10B981', 'briefcase', true),
  ('child_benefit', 'Kindergeld', 'income', '#F59E0B', 'baby', true),
  ('refunds', 'Erstattungen', 'income', '#3B82F6', 'rotate-ccw', true),
  ('household_contribution', 'Haushaltsbeitrag', 'income', '#6366F1', 'users', true),
  ('other_income', 'Sonstige Einnahmen', 'income', '#70757D', 'circle', true);

-- ---------------------------------------------------------------------
create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  kind public.tx_kind not null check (kind in ('income', 'expense')),
  amount_cents bigint not null check (amount_cents <> 0),
  category_id uuid references public.transaction_categories (id) on delete set null,
  obligation_type public.obligation_type not null default 'custom',
  frequency public.recurrence_freq not null default 'monthly',
  interval_count smallint not null default 1 check (interval_count between 1 and 24),
  start_date date not null,
  end_date date,
  is_certain boolean not null default true,   -- für Prognose-Szenarien
  notice_period text check (char_length(notice_period) <= 80),
  contract_end date,
  active boolean not null default true,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'income') = (amount_cents > 0)),
  check (end_date is null or end_date >= start_date)
);
create index recurring_account_idx on public.recurring_transactions (account_id);
create trigger recurring_touch before update on public.recurring_transactions
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  kind public.tx_kind not null,
  status public.tx_status not null default 'posted',
  amount_cents bigint not null check (amount_cents <> 0),
  booked_on date not null default current_date,
  description text not null default '' check (char_length(description) <= 200),
  counterparty text check (char_length(counterparty) <= 120),
  category_id uuid references public.transaction_categories (id) on delete set null,
  note text check (char_length(note) <= 2000),
  transfer_group_id uuid,
  recurring_id uuid references public.recurring_transactions (id) on delete set null,
  recurring_due_date date,
  related_transaction_id uuid references public.transactions (id) on delete set null, -- Teilzahlung/Rückerstattung
  receipt_document_id uuid,
  source text not null default 'manual' check (source in ('manual', 'csv', 'shopping', 'vehicle', 'ai', 'recurring', 'debt')),
  idempotency_key text check (char_length(idempotency_key) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'income' and amount_cents > 0) or (kind = 'expense' and amount_cents < 0)
         or (kind = 'refund' and amount_cents > 0) or kind = 'transfer'),
  check ((kind = 'transfer') = (transfer_group_id is not null)),
  check ((recurring_id is null) or (recurring_due_date is not null))
);
-- Nicht partiell, damit ON CONFLICT (owner_id, idempotency_key) nutzbar ist (NULL-Werte bleiben verschieden)
create unique index transactions_idempotency on public.transactions (owner_id, idempotency_key);
create index transactions_account_date on public.transactions (account_id, booked_on desc);
create index transactions_category on public.transactions (category_id);
create index transactions_recurring on public.transactions (recurring_id, recurring_due_date);
create index transactions_transfer on public.transactions (transfer_group_id);
create trigger transactions_touch before update on public.transactions
  for each row execute function private.touch_updated_at();

-- Zugriffsregeln, die sich aus dem Konto ableiten
create or replace function private.can_read_account(acc uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(a.owner_id, a.household_id, a.visibility, 'accounts', a.id, 3)
                   from public.accounts a where a.id = acc), false)
$$;
create or replace function private.can_write_account(acc uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select private.can_read(a.owner_id, a.household_id, a.visibility, 'accounts', a.id, 3)
                          and (a.household_id is null and a.owner_id = (select auth.uid())
                               or a.household_id is not null and coalesce(private.member_level(a.household_id), 0) >= 3)
                   from public.accounts a where a.id = acc), false)
$$;

alter table public.transactions enable row level security;
create policy tx_select on public.transactions for select to authenticated
  using (private.can_read_account(account_id));
create policy tx_insert on public.transactions for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.can_write_account(account_id));
create policy tx_update on public.transactions for update to authenticated
  using (private.can_write_account(account_id))
  with check (private.can_write_account(account_id));
create policy tx_delete on public.transactions for delete to authenticated
  using (private.can_write_account(account_id)
         and (owner_id = (select auth.uid()) or exists (
           select 1 from public.accounts a where a.id = account_id and a.household_id is not null
             and coalesce(private.member_level(a.household_id), 0) >= 4)));

alter table public.recurring_transactions enable row level security;
create policy rec_select on public.recurring_transactions for select to authenticated
  using (private.can_read_account(account_id));
create policy rec_insert on public.recurring_transactions for insert to authenticated
  with check (owner_id = (select auth.uid()) and private.can_write_account(account_id));
create policy rec_update on public.recurring_transactions for update to authenticated
  using (private.can_write_account(account_id)) with check (private.can_write_account(account_id));
create policy rec_delete on public.recurring_transactions for delete to authenticated
  using (private.can_write_account(account_id));

-- Kategorie muss zur Buchungsart passen und für den Nutzer sichtbar sein
create or replace function private.check_tx_category()
returns trigger language plpgsql as $$
declare ck text;
begin
  if new.category_id is null or new.kind = 'transfer' then return new; end if;
  select kind into ck from public.transaction_categories where id = new.category_id;
  if ck is null then raise exception 'Kategorie nicht gefunden'; end if;
  if (new.kind = 'income' and ck <> 'income') or (new.kind = 'expense' and ck <> 'expense') then
    raise exception 'Kategorie passt nicht zur Buchungsart';
  end if;
  return new;
end $$;
create trigger transactions_category_check before insert or update on public.transactions
  for each row execute function private.check_tx_category();

-- Umbuchung atomar anlegen (zwei Buchungen, gleiche Gruppe, Summe 0)
create or replace function public.create_transfer(
  p_from uuid, p_to uuid, p_amount_cents bigint, p_booked_on date default current_date,
  p_description text default 'Umbuchung', p_idempotency_key text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  g uuid := gen_random_uuid();
  existing uuid;
begin
  if p_amount_cents <= 0 then raise exception 'Betrag muss positiv sein'; end if;
  if p_from = p_to then raise exception 'Quell- und Zielkonto müssen verschieden sein'; end if;
  if p_idempotency_key is not null then
    select transfer_group_id into existing from public.transactions
    where owner_id = (select auth.uid()) and idempotency_key = p_idempotency_key || ':out';
    if existing is not null then return existing; end if;
  end if;
  insert into public.transactions (owner_id, account_id, kind, amount_cents, booked_on, description, transfer_group_id, idempotency_key)
  values ((select auth.uid()), p_from, 'transfer', -p_amount_cents, p_booked_on, p_description, g,
          case when p_idempotency_key is null then null else p_idempotency_key || ':out' end);
  insert into public.transactions (owner_id, account_id, kind, amount_cents, booked_on, description, transfer_group_id, idempotency_key)
  values ((select auth.uid()), p_to, 'transfer', p_amount_cents, p_booked_on, p_description, g,
          case when p_idempotency_key is null then null else p_idempotency_key || ':in' end);
  return g;
end $$;

-- Kontostände (RLS greift über security_invoker)
create view public.account_balances with (security_invoker = true) as
select a.id as account_id, a.owner_id, a.household_id, a.visibility, a.name, a.type, a.is_liquid, a.archived,
       a.opening_balance_cents
         + coalesce(sum(t.amount_cents) filter (where t.status = 'posted'), 0) as balance_cents,
       coalesce(sum(t.amount_cents) filter (where t.status = 'pending'), 0) as pending_cents
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;

-- ---------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  category_id uuid references public.transaction_categories (id) on delete set null,
  period public.budget_period not null default 'monthly',
  start_date date,
  end_date date,
  amount_cents bigint not null check (amount_cents > 0),
  reserve_in_free_money boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period <> 'custom' or (start_date is not null and end_date is not null and end_date >= start_date))
);
select private.apply_shareable_rls('budgets', 2, 3);
insert into private.shareable_tables values ('budgets');

-- ---------------------------------------------------------------------
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  creditor text not null check (char_length(creditor) between 1 and 120),
  original_cents bigint not null check (original_cents > 0),
  interest_rate numeric(6, 3) not null default 0 check (interest_rate between 0 and 100),
  monthly_rate_cents bigint not null default 0 check (monthly_rate_cents >= 0),
  start_date date not null default current_date,
  next_due_date date,
  account_id uuid references public.accounts (id) on delete set null,
  note text check (char_length(note) <= 1000),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('debts', 3, 3);
insert into private.shareable_tables values ('debts');

create table public.debt_payments (
  id uuid primary key default gen_random_uuid(),
  debt_id uuid not null references public.debts (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  paid_on date not null default current_date,
  principal_cents bigint not null check (principal_cents >= 0),
  interest_cents bigint not null default 0 check (interest_cents >= 0),
  is_special boolean not null default false,  -- Sondertilgung
  transaction_id uuid references public.transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  check (principal_cents + interest_cents > 0)
);
create index debt_payments_debt_idx on public.debt_payments (debt_id, paid_on);
alter table public.debt_payments enable row level security;
create policy debt_payments_select on public.debt_payments for select to authenticated
  using (exists (select 1 from public.debts d where d.id = debt_id));
create policy debt_payments_write on public.debt_payments for all to authenticated
  using (exists (select 1 from public.debts d where d.id = debt_id
                 and private.can_write(d.owner_id, d.household_id, d.visibility, 3)))
  with check (owner_id = (select auth.uid()) and exists (select 1 from public.debts d where d.id = debt_id
                 and private.can_write(d.owner_id, d.household_id, d.visibility, 3)));

-- ---------------------------------------------------------------------
create table public.expected_income (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  title text not null check (char_length(title) between 1 and 120),
  income_type public.expected_income_type not null default 'other',
  amount_cents bigint not null check (amount_cents > 0),
  received_cents bigint not null default 0 check (received_cents >= 0),
  expected_on date not null,
  status public.expected_income_status not null default 'planned',
  account_id uuid references public.accounts (id) on delete set null,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (received_cents <= amount_cents)
);
select private.apply_shareable_rls('expected_income', 3, 3);
insert into private.shareable_tables values ('expected_income');

-- Eingang verbuchen: erzeugt eine echte Buchung (genau einmal pro Schlüssel)
create or replace function public.receive_expected_income(
  p_id uuid, p_amount_cents bigint, p_account uuid, p_booked_on date default current_date,
  p_idempotency_key text default null
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  ei public.expected_income;
  tx uuid;
  key text := coalesce(p_idempotency_key, 'expected:' || p_id::text || ':' || p_amount_cents || ':' || p_booked_on);
begin
  select * into ei from public.expected_income where id = p_id for update;
  if not found then raise exception 'Nicht gefunden'; end if;
  select id into tx from public.transactions where owner_id = (select auth.uid()) and idempotency_key = key;
  if tx is not null then return tx; end if;
  if p_amount_cents <= 0 or ei.received_cents + p_amount_cents > ei.amount_cents then
    raise exception 'Betrag übersteigt den erwarteten Betrag';
  end if;
  insert into public.transactions (owner_id, account_id, kind, amount_cents, booked_on, description, source, idempotency_key)
  values ((select auth.uid()), p_account, 'income', p_amount_cents, p_booked_on, ei.title, 'manual', key)
  returning id into tx;
  update public.expected_income
    set received_cents = received_cents + p_amount_cents,
        status = case when received_cents + p_amount_cents >= amount_cents then 'received'
                      else 'partially_received' end::public.expected_income_status,
        account_id = coalesce(account_id, p_account)
    where id = p_id;
  return tx;
end $$;

-- ---------------------------------------------------------------------
create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete cascade,
  visibility public.visibility not null default 'private',
  name text not null check (char_length(name) between 1 and 80),
  target_cents bigint not null check (target_cents > 0),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  reserved_cents bigint not null default 0 check (reserved_cents >= 0), -- Rücklage, mindert "frei verfügbar"
  target_date date,
  account_id uuid references public.accounts (id) on delete set null,
  color text not null default '#10B981' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
select private.apply_shareable_rls('savings_goals', 2, 3);
insert into private.shareable_tables values ('savings_goals');

-- Aufteilung gemeinsamer Ausgaben (nur Haushaltskonten)
create table public.expense_splits (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  share_cents bigint not null check (share_cents >= 0),
  settled_at timestamptz,
  unique (transaction_id, user_id)
);
alter table public.expense_splits enable row level security;
create policy splits_select on public.expense_splits for select to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id));
create policy splits_write on public.expense_splits for all to authenticated
  using (exists (select 1 from public.transactions t where t.id = transaction_id and private.can_write_account(t.account_id)))
  with check (exists (select 1 from public.transactions t join public.accounts a on a.id = t.account_id
                      where t.id = transaction_id and a.household_id is not null
                        and private.can_write_account(t.account_id)
                        and private.is_active_member_of(a.household_id, user_id)));

revoke execute on all functions in schema public from public, anon;
