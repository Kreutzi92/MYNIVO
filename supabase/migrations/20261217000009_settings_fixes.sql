-- =====================================================================
-- MYNIVO · Migration 9 · Korrekturen für Kontolöschung & Einstellungen
-- =====================================================================

-- Dokumente: Der Pfad muss beim HOCHLADEN im Ordner der hochladenden Person
-- liegen. Ein statischer CHECK (Pfad = owner_id) verhinderte aber, dass
-- prepare_account_deletion() geteilte Dokumente an die Haushaltseigentümer
-- überträgt – die Kontolöschung schlug dann fehl. Prüfung daher nur beim Anlegen
-- und bei Pfadänderungen; Eigentümerwechsel bleibt möglich.
alter table public.documents drop constraint if exists documents_path_owner;

create or replace function private.check_document_path()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.storage_path is distinct from old.storage_path then
    if split_part(new.storage_path, '/', 1) <> (select auth.uid())::text then
      raise exception 'Dateipfad gehört nicht zur angemeldeten Person' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger documents_path_check before insert or update on public.documents
  for each row execute function private.check_document_path();

-- Leserecht auf Dateien folgt weiterhin dem Dokument-Datensatz (Policy
-- documents_read_via_row). Übertragene Dateien bleiben im Ordner der
-- ursprünglichen Person liegen und sind für den Haushalt weiter lesbar.

-- Eigene Benachrichtigungen gesammelt als gelesen markieren / aufräumen
create or replace function public.mark_all_notifications_read()
returns int language sql security invoker set search_path = '' as $$
  with u as (
    update public.notifications set read_at = now()
    where user_id = (select auth.uid()) and read_at is null
    returning 1
  ) select count(*)::int from u
$$;

revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
