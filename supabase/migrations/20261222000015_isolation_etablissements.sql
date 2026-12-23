-- =====================================================================
-- Isolation entre établissements : corrections issues de l'audit du 22/12/2026.
-- Tests : web/scripts/test-isolation.mjs
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Rattachements croisés
-- Ces déclencheurs s'exécutaient avec les droits de l'appelant : une fiche d'une autre école étant
-- invisible (RLS), la comparaison valait NULL et le contrôle laissait passer. Ils lisent désormais
-- la vraie valeur, quel que soit l'appelant.
-- ---------------------------------------------------------------------
alter function public.check_same_school() security definer set search_path = public;
alter function public.check_distance() security definer set search_path = public;
alter function public.check_vie_scolaire() security definer set search_path = public;
alter function public.check_delegate() security definer set search_path = public;
revoke execute on function public.check_same_school(), public.check_distance(), public.check_vie_scolaire(), public.check_delegate()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Comptes : une école ne rattache que les comptes qu'elle a créés
-- ---------------------------------------------------------------------
-- École qui a créé le compte (et connaît donc son mot de passe provisoire). Pas de clé étrangère :
-- l'information doit survivre à la suppression de l'école.
alter table public.profiles add column if not exists created_by_school uuid;

create or replace function public.protect_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.is_super_admin, new.created_by_school) is distinct from (old.is_super_admin, old.created_by_school)
     and coalesce(auth.role(), '') <> 'service_role' and current_user <> 'postgres' then
    raise exception 'Modification non autorisée';
  end if;
  return new;
end $$;

-- Vrai si l'administrateur appelant peut rattacher ce compte à son école
create or replace function public.can_link_account(p_school uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or (public.is_school_admin(p_school) and (
    exists (select 1 from public.memberships m where m.school_id = p_school and m.user_id = p_user)
    or exists (select 1 from public.profiles p where p.id = p_user and p.created_by_school = p_school)))
$$;
revoke all on function public.can_link_account(uuid, uuid) from public, anon;
grant execute on function public.can_link_account(uuid, uuid) to authenticated;

-- Appels directs à l'API uniquement (current_user = authenticated) : les fonctions internes de la
-- plateforme, déjà contrôlées, s'exécutent en « postgres ».
create or replace function public.protect_membership() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'authenticated' and not public.can_link_account(new.school_id, new.user_id) then
    raise exception 'Ce compte n''appartient pas à votre établissement';
  end if;
  return new;
end $$;
revoke execute on function public.protect_membership() from public, anon, authenticated;
drop trigger if exists protect_membership on public.memberships;
create trigger protect_membership before insert or update of school_id, user_id on public.memberships
  for each row execute function public.protect_membership();

-- Comptes partagés de la démonstration publique : leur mot de passe est affiché sur le site
create or replace function public.is_demo_account() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select coalesce((select email like '%@demo.ecoleconnect.test' from auth.users where id = auth.uid()), false)
$$;
revoke all on function public.is_demo_account() from public, anon, authenticated;

create or replace function public.school_create_login(p_school uuid, p_email text, p_password text, p_full_name text,
  p_username text default null, p_civility text default null)
returns table (user_id uuid, created boolean)
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  uid uuid; v_email text := lower(trim(p_email)); v_confirmed timestamptz; v_origin uuid;
  v_super boolean := public.is_super_admin();
begin
  if not (public.is_school_admin(p_school) or v_super) then raise exception 'Action non autorisée'; end if;
  if public.is_demo_account() then raise exception 'Action désactivée dans la démonstration'; end if;
  if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Mot de passe trop court'; end if;

  select u.id, u.email_confirmed_at, p.created_by_school into uid, v_confirmed, v_origin
  from auth.users u left join public.profiles p on p.id = u.id where lower(u.email) = v_email limit 1;
  if uid is not null then
    -- Compte existant : jamais rattaché si une autre école, ou une inscription non confirmée,
    -- peut en connaître le mot de passe.
    if public.can_link_account(p_school, uid) and v_confirmed is not null
       and (v_origin is null or v_origin = p_school) then
      return query select uid, false; return;
    end if;
    raise exception 'Cette adresse e-mail est déjà utilisée par un autre compte. Indiquez une autre adresse ou contactez l''assistance ÉcoleConnect.';
  end if;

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
  -- Un compte ouvert par le Super Administrateur (chef d'établissement) n'est lié à aucune école d'origine
  if not v_super then update public.profiles set created_by_school = p_school where id = uid; end if;
  return query select uid, true;
end $$;

create or replace function public.school_reset_password(p_school uuid, p_user uuid, p_password text)
returns void language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if public.is_demo_account() then raise exception 'Action désactivée dans la démonstration'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Mot de passe trop court'; end if;
  if not exists (select 1 from public.memberships where school_id = p_school and user_id = p_user) then
    raise exception 'Compte introuvable dans votre établissement'; end if;
  if exists (select 1 from public.memberships where user_id = p_user and school_id <> p_school)
     or exists (select 1 from public.profiles where id = p_user and is_super_admin) then
    raise exception 'Compte partagé avec un autre établissement'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- 3. Connexion par identifiant : 10 échecs maximum par tranche de 10 minutes
-- (cette fonction contournait la limitation d'essais de Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.login_throttle (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failures integer not null default 0,
  since timestamptz not null default now()
);
alter table public.login_throttle enable row level security;  -- aucune règle : inaccessible par l'API
revoke all on public.login_throttle from anon, authenticated;

create or replace function public.login_email(p_username text, p_password text)
returns text language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare v_id uuid; v_email text; v_hash text; v_failures integer;
begin
  select u.id, u.email, u.encrypted_password into v_id, v_email, v_hash
  from public.profiles p join auth.users u on u.id = p.id
  where p.username = lower(trim(p_username)) and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
  limit 1;
  if v_id is null or v_hash is null then perform pg_sleep(0.3); return null; end if;

  -- L'essai est compté avant la vérification : des appels simultanés ne contournent pas la limite.
  insert into public.login_throttle as l (user_id, failures) values (v_id, 1)
  on conflict (user_id) do update set
    failures = case when l.since < now() - interval '10 minutes' then 1 else l.failures + 1 end,
    since = case when l.since < now() - interval '10 minutes' then now() else l.since end
  returning l.failures into v_failures;
  if v_failures > 10 then return null; end if;

  -- Pas de pause ici : la ligne du compteur est verrouillée, elle bloquerait les autres essais.
  if extensions.crypt(p_password, v_hash) <> v_hash then return null; end if;
  delete from public.login_throttle where user_id = v_id;
  return v_email;
end $$;
