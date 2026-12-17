-- Connexion par identifiant (ex. awa.diop) sans clé de service : renvoie l'adresse e-mail du compte
-- uniquement si le mot de passe est juste (aucune fuite des adresses par simple identifiant).
create or replace function public.login_email(p_username text, p_password text)
returns text language plpgsql stable security definer set search_path = public, extensions, auth as $$
declare v_email text; v_hash text;
begin
  select u.email, u.encrypted_password into v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(trim(p_username)) and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
  limit 1;
  if v_email is null or v_hash is null or extensions.crypt(p_password, v_hash) <> v_hash then
    perform pg_sleep(0.3);
    return null;
  end if;
  return v_email;
end $$;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;

-- =====================================================================
-- Comptes créés par l'établissement sans clé de service : chaque fonction vérifie elle-même
-- que l'appelant administre l'établissement concerné.
-- =====================================================================
create or replace function public.school_create_login(p_school uuid, p_email text, p_password text, p_full_name text,
  p_username text default null, p_civility text default null)
returns table (user_id uuid, created boolean)
language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid; v_email text := lower(trim(p_email));
begin
  if not (public.is_school_admin(p_school) or public.is_super_admin()) then raise exception 'Action non autorisée'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Mot de passe trop court'; end if;
  select id into uid from auth.users where lower(email) = v_email limit 1;
  if uid is not null then return query select uid, false; return; end if;
  uid := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_strip_nulls(jsonb_build_object('full_name', p_full_name, 'username', nullif(lower(p_username), ''),
      'civility', case when p_civility in ('M','Mme') then p_civility end)),
    now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', v_email, 'email_verified', true),
    'email', null, now(), now());
  return query select uid, true;
end $$;
revoke all on function public.school_create_login(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.school_create_login(uuid, text, text, text, text, text) to authenticated;

create or replace function public.school_reset_password(p_school uuid, p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Mot de passe trop court'; end if;
  if not exists (select 1 from public.memberships where school_id = p_school and user_id = p_user) then
    raise exception 'Compte introuvable dans votre établissement'; end if;
  if exists (select 1 from public.memberships where user_id = p_user and school_id <> p_school)
     or exists (select 1 from public.profiles where id = p_user and is_super_admin) then
    raise exception 'Compte partagé avec un autre établissement'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;
revoke all on function public.school_reset_password(uuid, uuid, text) from public, anon;
grant execute on function public.school_reset_password(uuid, uuid, text) to authenticated;

create or replace function public.username_taken(p_username text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where username = lower(p_username))
$$;
revoke all on function public.username_taken(text) from public, anon;
grant execute on function public.username_taken(text) to authenticated;

-- Tâches de la plateforme accessibles au Super Administrateur connecté
create or replace function public.super_refresh_school_statuses() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then return 0; end if;
  return public.refresh_school_statuses();
end $$;
revoke all on function public.super_refresh_school_statuses() from public, anon;
grant execute on function public.super_refresh_school_statuses() to authenticated;

create or replace function public.super_next_invoice_number() returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_super_admin() then raise exception 'Action non autorisée'; end if;
  return public.next_invoice_number();
end $$;
revoke all on function public.super_next_invoice_number() from public, anon;
grant execute on function public.super_next_invoice_number() to authenticated;
