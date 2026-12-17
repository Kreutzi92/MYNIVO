-- =====================================================================
-- MYNIVO · Migration 11 · Realtime für Finanzen (local-first Abgleich)
-- Änderungen anderer Haushaltsmitglieder an Konten, Budgets usw. sollen
-- den lokalen Datenbestand sofort aktualisieren. postgres_changes respektiert RLS.
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['accounts', 'budgets', 'recurring_transactions', 'expected_income', 'savings_goals', 'debts'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
