-- Site privé : connexion par numéro d'identifiant (matricule),
-- et pas d'espace parent dans les établissements après le bac.

-- L'identifiant est le nom de connexion ou le numéro (matricule) d'un élève. Deux écoles peuvent utiliser
-- le même numéro : seul le compte dont le mot de passe est juste est retenu, sans révéler lesquels existent.
create or replace function public.login_email(p_username text, p_password text)
returns text language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare c record; v_id text := lower(trim(p_username)); v_failures integer; v_email text; v_ok uuid[] := '{}'; v_seen uuid[] := '{}';
begin
  for c in
    select u.id, u.email, u.encrypted_password as hash from auth.users u
    where u.id in (
        select p.id from public.profiles p where p.username = v_id
        union
        select s.user_id from public.students s where lower(s.matricule) = v_id and s.status = 'actif' and s.user_id is not null)
      and u.encrypted_password is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    order by u.id limit 20
  loop
    v_seen := v_seen || c.id;
    -- L'essai est compté avant la vérification : des appels simultanés ne contournent pas la limite.
    insert into public.login_throttle as l (user_id, failures) values (c.id, 1)
    on conflict (user_id) do update set
      failures = case when l.since < now() - interval '10 minutes' then 1 else l.failures + 1 end,
      since = case when l.since < now() - interval '10 minutes' then now() else l.since end
    returning l.failures into v_failures;
    continue when v_failures > 10;
    if extensions.crypt(p_password, c.hash) = c.hash then
      v_ok := v_ok || c.id; v_email := c.email;
    end if;
  end loop;
  if cardinality(v_seen) = 0 then perform pg_sleep(0.3); return null; end if;
  -- Pas de pause ici : les compteurs sont verrouillés, elle bloquerait les autres essais.
  if cardinality(v_ok) <> 1 then return null; end if;
  -- Connexion réussie : elle ne compte pas comme un échec pour l'homonyme de numéro d'une autre école.
  update public.login_throttle set failures = case when user_id = v_ok[1] then 0 else greatest(failures - 1, 0) end
  where user_id = any(v_seen);
  return v_email;
end $$;
revoke all on function public.login_email(text, text) from public;
grant execute on function public.login_email(text, text) to anon, authenticated;

create index if not exists students_matricule_login on public.students (lower(matricule)) where user_id is not null;

-- Après le bac, l'étudiant est seul responsable de son dossier : le rôle parent n'y ouvre aucun droit.
create or replace function public.has_role(p_school uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m join public.schools s on s.id = m.school_id
    where m.user_id = auth.uid() and m.school_id = p_school and m.active
      and m.role = any(p_roles) and s.status <> 'suspendu'
      and (m.role <> 'parent' or s.school_type not in ('superieur', 'formation_pro'))
  )
$$;

create or replace function public.my_schools()
returns table (school_id uuid, school_name text, school_code text, status public.school_status,
               logo_url text, role public.app_role, staff_title text,
               brand_primary text, brand_secondary text, logo_version bigint, school_type text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.code, s.status, s.logo_url, m.role, m.staff_title,
         s.brand_primary, s.brand_secondary, extract(epoch from l.updated_at)::bigint, s.school_type::text
  from public.memberships m join public.schools s on s.id = m.school_id
  left join public.school_logos l on l.school_id = s.id
  where m.user_id = auth.uid() and m.active
    and (m.role <> 'parent' or s.school_type not in ('superieur', 'formation_pro'))
  order by s.name, m.role
$$;
