-- Dispo / Kreditrahmen je Konto (Spalte credit_limit_cents existiert bereits) in der Saldo-Ansicht verfügbar machen
create or replace view public.account_balances with (security_invoker = true) as
select a.id as account_id, a.owner_id, a.household_id, a.visibility, a.name, a.type, a.is_liquid, a.archived,
       a.opening_balance_cents
         + coalesce(sum(t.amount_cents) filter (where t.status = 'posted'), 0) as balance_cents,
       coalesce(sum(t.amount_cents) filter (where t.status = 'pending'), 0) as pending_cents,
       coalesce(a.credit_limit_cents, 0) as credit_limit_cents
from public.accounts a
left join public.transactions t on t.account_id = a.id
group by a.id;
