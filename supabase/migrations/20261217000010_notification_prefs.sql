-- =====================================================================
-- MYNIVO · Migration 10 · Benachrichtigungs-Einstellungen wirksam machen
-- =====================================================================

-- Typ-Präfix → Einstellungsschlüssel. Unbekannte Typen werden immer zugestellt.
create or replace function private.notification_pref_key(t text)
returns text language sql immutable set search_path = '' as $$
  select case split_part(t, '.', 1)
    when 'budget' then 'budget'
    when 'task' then 'tasks' when 'chore' then 'tasks'
    when 'event' then 'events'
    when 'household' then 'household' when 'member' then 'household' when 'shopping' then 'household' when 'inventory' then 'household'
    when 'health' then 'health' when 'medication' then 'health'
    when 'document' then 'documents'
    when 'vehicle' then 'vehicles'
    else null end;
$$;

-- Vor dem Einfügen prüfen, ob der Empfänger die Kategorie abgeschaltet hat.
create or replace function private.filter_notification()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  k text := private.notification_pref_key(new.type);
  enabled boolean;
begin
  if k is null then return new; end if;
  select coalesce((s.notification_prefs ->> k)::boolean, true) into enabled
  from public.user_settings s where s.user_id = new.user_id;
  if enabled is false then return null; end if;
  return new;
end $$;

drop trigger if exists notifications_filter on public.notifications;
create trigger notifications_filter before insert on public.notifications
  for each row execute function private.filter_notification();

-- Erinnerungen erweitern: Termine (eigene, mit Erinnerung) und Medikamente (heute fällig, noch nicht genommen).
create or replace function public.generate_my_reminders()
returns int language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  tz text;
  today date;
  n int := 0;
  c int;
begin
  if me is null then return 0; end if;
  select coalesce(s.timezone, 'Europe/Berlin') into tz from public.user_settings s where s.user_id = me;
  tz := coalesce(tz, 'Europe/Berlin');
  today := (now() at time zone tz)::date;

  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select me, 'task.due', 'Aufgabe fällig: ' || t.title, null, '/aufgaben', 'task:' || t.id || ':' || to_char(t.due_at, 'YYYY-MM-DD')
  from public.tasks t
  where t.status <> 'done' and t.due_at is not null and t.due_at < now() + interval '1 day'
    and (t.assignee_id = me or (t.assignee_id is null and t.owner_id = me))
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  -- Einzeltermine: Erinnerung, sobald der früheste Erinnerungszeitpunkt erreicht ist
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select me, 'event.reminder', 'Termin: ' || e.title,
         case when e.all_day then 'Ganztägig am ' || to_char(e.starts_at at time zone tz, 'DD.MM.')
              else to_char(e.starts_at at time zone tz, 'DD.MM., HH24:MI') || ' Uhr' end,
         '/kalender', 'event:' || e.id || ':' || to_char(e.starts_at, 'YYYYMMDDHH24MI')
  from public.events e
  where e.owner_id = me and e.rrule is null and cardinality(e.reminder_minutes) > 0
    and e.starts_at > now()
    and e.starts_at - make_interval(mins => (select max(m) from unnest(e.reminder_minutes) m)) <= now()
  on conflict (user_id, dedupe_key) do nothing;
  get diagnostics c = row_count; n := n + c;

  -- Medikamente: je geplanter Uhrzeit von heute, die vorbei ist und noch keinen Eintrag hat
  insert into public.notifications (user_id, type, title, body, link, dedupe_key)
  select me, 'medication.due', 'Medikament: ' || m.name, m.dosage, '/gesundheit',
         'med:' || m.id || ':' || today || ':' || to_char(t, 'HH24MI')
  from public.medications m, unnest(m.times_of_day) t
  where m.owner_id = me and m.active and m.remind
    and m.start_date <= today and (m.end_date is null or m.end_date >= today)
    and (today + t) at time zone tz <= now()
    and not exists (select 1 from public.medication_logs l
                    where l.medication_id = m.id and (l.taken_at at time zone tz)::date = today)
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
grant execute on function public.generate_my_reminders() to authenticated;
