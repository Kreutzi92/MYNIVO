-- =====================================================================
-- MYNIVO · Migration 5 · Storage, Realtime, Kontolöschung, Datenexport
-- =====================================================================

-- ---------------------------------------------------------------------
-- Storage: ausschließlich private Buckets
-- Pfadkonvention: <user_id>/<uuid>.<ext>
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documents', 'documents', false, 26214400,
   array['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic']),
  ('avatars', 'avatars', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- Upload nur in den eigenen Ordner
create policy "documents_upload_own_folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Lesen: nur wenn der zugehörige Dokument-Datensatz per RLS lesbar ist
create policy "documents_read_via_row" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (select 1 from public.documents d where d.storage_path = name)));
create policy "documents_delete_own" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "avatars_own_write" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_own_update" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "avatars_own_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Avatare: eigene + die von aktiven Mitgliedern gemeinsamer Haushalte
create policy "avatars_read_household" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or exists (
      select 1 from public.household_members me
      join public.household_members other on other.household_id = me.household_id
      where me.user_id = (select auth.uid()) and me.status = 'active'
        and other.status = 'active' and other.user_id::text = (storage.foldername(name))[1])));

-- ---------------------------------------------------------------------
-- Realtime: postgres_changes respektiert RLS (Supabase Realtime)
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.shopping_items, public.shopping_lists, public.tasks, public.subtasks,
  public.events, public.notifications, public.household_members,
  public.transactions, public.meal_plans, public.notes;

-- Für DELETE-Events vollständige Zeilen (RLS-Prüfung der alten Zeile)
alter table public.shopping_items replica identity full;
alter table public.tasks replica identity full;

-- ---------------------------------------------------------------------
-- Kontolöschung vorbereiten: Eigentümer-Haushalte müssen vorher
-- übertragen oder gelöscht werden; geteilte Haushaltsinhalte gehen an
-- den Haushaltseigentümer über, alles Private wird mit dem Konto gelöscht.
-- ---------------------------------------------------------------------
create or replace function public.prepare_account_deletion()
returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  t text;
  owned text;
begin
  if me is null then raise exception 'Nicht angemeldet' using errcode = '42501'; end if;
  select string_agg(h.name, ', ') into owned
  from public.household_members m join public.households h on h.id = m.household_id
  where m.user_id = me and m.role = 'owner' and m.status = 'active'
    and exists (select 1 from public.household_members o
                where o.household_id = m.household_id and o.status = 'active' and o.user_id <> me);
  if owned is not null then
    raise exception 'Bitte übertrage zuerst die Eigentümerschaft: %', owned;
  end if;
  -- Alleinige Haushalte löschen
  delete from public.households h where exists (
    select 1 from public.household_members m
    where m.household_id = h.id and m.user_id = me and m.role = 'owner' and m.status = 'active');
  -- Geteilte Inhalte an Haushaltseigentümer übertragen
  perform set_config('mynivo.allow_owner_change', 'on', true);
  for t in select name from private.shareable_tables union select 'products' union select 'inventory' union select 'meal_plans' loop
    execute format($q$
      update public.%I r set owner_id = o.user_id
      from public.household_members o
      where r.owner_id = $1 and r.household_id is not null and r.visibility = 'household'
        and o.household_id = r.household_id and o.role = 'owner' and o.status = 'active'$q$, t) using me;
  end loop;
  perform set_config('mynivo.allow_owner_change', 'off', true);
end $$;

revoke execute on all functions in schema public from public, anon;
