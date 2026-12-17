-- Einladung per E-Mail-Adresse
-- * gilt unbegrenzt (bis widerrufen), weil sie an eine bestätigte E-Mail-Adresse gebunden ist
-- * wer sich mit dieser Adresse registriert und sie bestätigt, gehört automatisch zum Haushalt
-- * unbestätigte Adressen lösen nichts aus – sonst könnte sich jeder mit fremder Adresse einschleichen

alter table public.household_invitations
  add column if not exists email text check (email is null or (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));

create unique index if not exists household_invitations_open_email
  on public.household_invitations (household_id, email)
  where email is not null and revoked_at is null and use_count = 0;

-- ---------------------------------------------------------------------
create or replace function public.create_email_invitation(
  p_household uuid, p_email text, p_role public.member_role default 'adult'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  lvl int := private.member_level(p_household);
  e text := lower(trim(p_email));
  c text;
  inv uuid;
begin
  if lvl is null or lvl < 4 then
    raise exception 'Nur Eigentümer oder Administratoren dürfen einladen' using errcode = '42501';
  end if;
  if p_role = 'owner' or private.role_level(p_role) >= lvl and lvl < 5 then
    raise exception 'Diese Rolle darfst du nicht vergeben' using errcode = '42501';
  end if;
  if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Bitte gib eine gültige E-Mail-Adresse ein';
  end if;
  if not public.check_rate_limit('invite:' || p_household, 20, 3600) then
    raise exception 'Zu viele Einladungen – bitte später erneut versuchen';
  end if;
  if exists (
    select 1 from public.household_members m join auth.users u on u.id = m.user_id
    where m.household_id = p_household and m.status = 'active' and lower(u.email) = e
  ) then
    raise exception 'Diese Person ist bereits Mitglied';
  end if;
  -- Offene Einladung an dieselbe Adresse: Rolle aktualisieren statt doppelt anlegen
  update public.household_invitations set role = p_role
    where household_id = p_household and email = e and revoked_at is null and use_count = 0
    returning id into inv;
  if inv is not null then return inv; end if;

  loop
    c := private.random_code();
    exit when not exists (select 1 from public.household_invitations i where i.code = c);
  end loop;
  insert into public.household_invitations (household_id, token_hash, code, role, created_by, expires_at, max_uses, email)
  values (p_household, extensions.digest(encode(extensions.gen_random_bytes(32), 'hex'), 'sha256'), c, p_role,
          (select auth.uid()), 'infinity', 1, e)
  returning id into inv;
  perform private.audit(p_household, 'invitation.create', 'household_invitations', inv, jsonb_build_object('role', p_role, 'email', true));

  -- Hat die Person schon ein bestätigtes Konto, tritt sie sofort bei
  perform private.claim_email_invitations(u.id, u.email)
    from auth.users u where lower(u.email) = e and u.email_confirmed_at is not null;
  return inv;
end $$;

revoke all on function public.create_email_invitation(uuid, text, public.member_role) from public, anon;
grant execute on function public.create_email_invitation(uuid, text, public.member_role) to authenticated;

-- ---------------------------------------------------------------------
-- Löst alle offenen E-Mail-Einladungen für eine bestätigte Adresse ein.
create or replace function private.claim_email_invitations(p_user uuid, p_email text)
returns int language plpgsql security definer set search_path = '' as $$
declare
  inv public.household_invitations;
  n int := 0;
  fresh boolean;
begin
  if p_user is null or p_email is null then return 0; end if;
  for inv in
    select * from public.household_invitations i
    where i.email = lower(p_email) and i.revoked_at is null and i.use_count < i.max_uses and i.expires_at > now()
    order by i.created_at
    for update
  loop
    perform set_config('mynivo.member_admin', 'on', true);
    insert into public.household_members (household_id, user_id, role)
    values (inv.household_id, p_user, inv.role)
    on conflict (household_id, user_id) do update
      set status = 'active', role = excluded.role, left_at = null, joined_at = now()
      where public.household_members.status <> 'active';
    perform set_config('mynivo.member_admin', 'off', true);

    update public.household_invitations set use_count = use_count + 1 where id = inv.id;

    -- Neu registriert: gleich im gemeinsamen Haushalt landen und die Haushaltswahl im Onboarding überspringen
    select s.onboarding_completed_at is null into fresh from public.user_settings s where s.user_id = p_user;
    update public.user_settings
      set active_household_id = coalesce(case when fresh then inv.household_id end, active_household_id, inv.household_id),
          onboarding_step = case when fresh then greatest(onboarding_step, 5) else onboarding_step end
      where user_id = p_user;

    insert into public.audit_logs (household_id, actor_id, action, entity, entity_id, meta)
    values (inv.household_id, p_user, 'member.join', 'household_members', p_user, jsonb_build_object('role', inv.role, 'via', 'email'));
    insert into public.notifications (user_id, household_id, type, title, body, link)
    select m.user_id, inv.household_id, 'member.join', 'Neues Mitglied',
           coalesce(nullif(p.first_name, ''), 'Jemand') || ' ist eurem Haushalt beigetreten.', '/einstellungen/haushalt'
    from public.household_members m left join public.profiles p on p.id = p_user
    where m.household_id = inv.household_id and m.status = 'active' and m.user_id <> p_user;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function private.claim_email_invitations(uuid, text) from public, anon, authenticated;

-- Für bereits angemeldete Konten (z. B. wenn die Einladung nach der Registrierung kam)
create or replace function public.claim_my_email_invitations()
returns int language sql security definer set search_path = '' as $$
  select private.claim_email_invitations(u.id, u.email)
  from auth.users u where u.id = (select auth.uid()) and u.email_confirmed_at is not null;
$$;
revoke all on function public.claim_my_email_invitations() from public, anon;
grant execute on function public.claim_my_email_invitations() to authenticated;

-- Automatisch, sobald eine E-Mail-Adresse bestätigt ist (Registrierung oder späterer Klick auf den Link).
-- Name mit „zz_“: läuft nach on_auth_user_created, das Profil und Einstellungen anlegt.
create or replace function private.on_email_confirmed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and (tg_op = 'INSERT' or old.email_confirmed_at is null) then
    perform private.claim_email_invitations(new.id, new.email);
  end if;
  return new;
end $$;

drop trigger if exists zz_claim_email_invitations on auth.users;
create trigger zz_claim_email_invitations after insert or update of email_confirmed_at on auth.users
  for each row execute function private.on_email_confirmed();
