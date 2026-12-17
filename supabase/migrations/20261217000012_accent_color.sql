-- Frei wählbare Akzentfarbe (Glas-/Neon-Design)
alter table public.user_settings
  add column if not exists accent text not null default 'violett'
  check (accent in ('violett', 'magenta', 'cyan', 'mint', 'sunset', 'blau', 'lime', 'koralle'));
