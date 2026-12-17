-- ICS-Re-Import per UPSERT: nicht-partieller Unique-Index (NULL-UIDs bleiben erlaubt, da NULLs verschieden sind)
drop index if exists public.events_ics_uid;
create unique index events_ics_uid on public.events (calendar_id, ics_uid);
