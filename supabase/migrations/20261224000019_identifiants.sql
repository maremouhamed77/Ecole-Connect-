-- Une seule page de connexion : le préfixe de l'identifiant ouvre directement le bon espace.
-- Deux registres séparés désignent un établissement :
--   school_codes : un code court de 4 chiffres (0001), pour les élèves, les parents et les enseignants ;
--   schools.enroll_no : l'année d'inscription et le rang (26-001), pour l'administration.
--   ELV-0001-0457           l'élève : le code de l'établissement, puis son numéro (matricule)
--   ETU-L-0001-0457         l'étudiant : cycle d'études (L licence, M master, D doctorat, F formation professionnelle), code, numéro
--   PAR-0001-0457           ses parents : le même numéro, chacun avec son compte et son mot de passe
--   ADM-LYC-26-001          l'administration : type d'établissement, année d'inscription, rang cette année-là
--                           (deuxième administrateur du même établissement : ADM-LYC-26-001-2)
--   PROF-0001-12            l'enseignant : le code de l'établissement, puis son rang
--   PLT-12345               l'équipe de la plateforme (Super Administrateur)
-- Le préfixe oriente. Les droits viennent toujours de memberships, jamais de l'identifiant.

-- Clés de comparaison : minuscules, espaces, tirets oubliés, type d'établissement et cycle d'études sont
-- sans importance (un étudiant qui passe en master garde l'usage de son ancien identifiant).
create or replace function public.login_key(p text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(regexp_replace(lower(p), '[^a-z0-9]', '', 'g'), '^adm(lyc|col|sup|for|eco)', 'adm'), '^etu[lmdf](?=\d)', 'etu')
$$;

-- ---------------------------------------------------------------------
-- Établissements : année d'inscription et rang (26-001), attribués une fois pour toutes
-- ---------------------------------------------------------------------
alter table public.schools add column if not exists enroll_no text;
create unique index if not exists schools_enroll_no on public.schools (enroll_no);
create table if not exists public.enroll_counters (year int primary key, last int not null);
alter table public.enroll_counters enable row level security;
revoke all on public.enroll_counters from public, anon, authenticated;

create or replace function public.next_enroll_no(p_demo boolean, p_day date) returns text
language plpgsql security definer set search_path = public as $$
declare y int := extract(year from p_day); n int;
begin
  if p_demo then -- écoles fictives : à partir de 901, elles ne prennent pas le rang d'une vraie école
    perform pg_advisory_xact_lock(hashtext('enroll_demo'));
    select min(g) into n from generate_series(901, 999) g
    where not exists (select 1 from schools where enroll_no = to_char(y % 100, 'FM00') || '-' || g);
  else -- la ligne du compteur est verrouillée : deux créations simultanées n'ont jamais le même rang
    insert into enroll_counters as c (year, last) values (y, 1)
    on conflict (year) do update set last = case when c.last = 900 then 1000 else c.last + 1 end returning last into n;
  end if;
  return to_char(y % 100, 'FM00') || '-' || case when n < 1000 then to_char(n, 'FM000') else n::text end;
end $$;
revoke all on function public.next_enroll_no(boolean, date) from public, anon, authenticated;

do $$ declare r record; begin
  for r in select id, is_demo, created_at from public.schools where enroll_no is null order by created_at, id
  loop update public.schools set enroll_no = public.next_enroll_no(r.is_demo, r.created_at::date) where id = r.id; end loop;
end $$;
alter table public.schools alter column enroll_no set not null;

create or replace function public.school_enroll_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.enroll_no := case when tg_op = 'INSERT' then next_enroll_no(new.is_demo, current_date) else old.enroll_no end;
  return new;
end $$;
revoke all on function public.school_enroll_no() from public, anon, authenticated;
create trigger school_enroll_no before insert or update of enroll_no on public.schools
  for each row execute function public.school_enroll_no();

-- ---------------------------------------------------------------------
-- Code court de l'établissement (0001) : registre indépendant de l'inscription. Un code attribué ne sert jamais à un autre.
-- ---------------------------------------------------------------------
create table if not exists public.school_codes (
  code text primary key check (code ~ '^\d{4}$'),
  school_id uuid unique references public.schools (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.school_codes enable row level security;
revoke all on public.school_codes from public, anon, authenticated;
grant select on public.school_codes to authenticated;
create policy "school_codes: lecture par les membres" on public.school_codes for select to authenticated
  using (exists (select 1 from public.schools s where s.id = school_id)); -- mêmes règles que l'établissement lui-même

create or replace function public.school_code() returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('school_codes'));
  -- Écoles fictives : à partir de 9001, elles ne prennent pas le code d'une vraie école.
  -- Recréées chaque nuit, elles reprennent le premier code fictif libéré.
  if new.is_demo then
    update school_codes set school_id = new.id where code = (select min(code) from school_codes where code > '9000' and school_id is null);
    if found then return null; end if;
  end if;
  select coalesce(max(code::int), case when new.is_demo then 9000 else 0 end) + 1 into n from school_codes where (code > '9000') = new.is_demo;
  if n > (case when new.is_demo then 9999 else 9000 end) then raise exception 'Plus aucun code d''établissement disponible'; end if;
  insert into school_codes (code, school_id) values (to_char(n, 'FM0000'), new.id);
  return null;
end $$;
revoke all on function public.school_code() from public, anon, authenticated;
create trigger school_code after insert on public.schools for each row execute function public.school_code();
insert into public.school_codes (code, school_id)
  select to_char(case when is_demo then 9000 else 0 end + row_number() over (partition by is_demo order by created_at, id), 'FM0000'), id from public.schools;

-- ---------------------------------------------------------------------
-- Cycle d'études de chaque niveau, après le bac : déduit du nom (« Master 1 »), corrigeable par l'établissement.
-- ---------------------------------------------------------------------
create or replace function public.guess_cycle(p_name text, p_type text) returns text language sql immutable set search_path = '' as $$
  select case
    when p_type not in ('superieur', 'formation_pro') then null
    when p_name ~* '\m(doctorat|doctorant|th[eè]se|phd|d ?[1-4]|bac ?\+ ?[678])\M' then 'D'
    when p_name ~* '\m(master|mast[eè]re|mba|msc|ing[eé]nieur|m ?[12]|bac ?\+ ?[45])\M' then 'M'
    when p_name ~* '\m(licence|bachelor|bts|dut|deug|deust|pr[eé]pa|l ?[123]|bac ?\+ ?[123])\M' then 'L'
    when p_type = 'formation_pro' or p_name ~* '\m(formation|certificat|cap|bep|bt|cpc)\M' then 'F'
    else 'L' end
$$;
alter table public.levels add column if not exists cycle text check (cycle in ('L', 'M', 'D', 'F'));
update public.levels l set cycle = public.guess_cycle(l.name, s.school_type) from public.schools s where s.id = l.school_id;

create or replace function public.level_cycle() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.cycle is null or (tg_op = 'UPDATE' and new.name <> old.name and new.cycle = old.cycle) then
    new.cycle := guess_cycle(new.name, (select school_type from schools where id = new.school_id));
  end if;
  return new;
end $$;
revoke all on function public.level_cycle() from public, anon, authenticated;
create trigger level_cycle before insert or update on public.levels for each row execute function public.level_cycle();

-- Identifiant d'un élève ou d'un étudiant. Sans classe, l'étudiant n'a pas encore de lettre : ETU-0001-0457.
create or replace function public.student_login(p_student uuid) returns text language sql stable security definer set search_path = public as $$
  select case when e.school_type not in ('superieur', 'formation_pro') then 'ELV-' else 'ETU-' || coalesce((
    select l.cycle || '-' from enrollments r join classes c on c.id = r.class_id join levels l on l.id = c.level_id
      join academic_years y on y.id = r.academic_year_id
    where r.student_id = s.id and r.status <> 'abandon' order by y.is_current desc, y.starts_on desc limit 1), '') end || k.code || '-' || s.matricule
  from students s join schools e on e.id = s.school_id join school_codes k on k.school_id = e.id where s.id = p_student
$$;
revoke all on function public.student_login(uuid) from public, anon, authenticated;

-- Pour l'administration : identifiants à remettre aux élèves et à leurs parents.
create or replace function public.family_login_ids(p_school uuid, p_students uuid[])
returns table (student_id uuid, student_no text, parent_no text) language sql stable security definer set search_path = public as $$
  select s.id, student_login(s.id), 'PAR-' || k.code || '-' || s.matricule
  from students s join school_codes k on k.school_id = s.school_id
  where s.school_id = p_school and s.id = any(p_students) and (has_role(p_school, array['admin']::app_role[]) or is_super_admin())
$$;
revoke all on function public.family_login_ids(uuid, uuid[]) from public, anon;
grant execute on function public.family_login_ids(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------------
-- Personnel : un identifiant par accès (une personne peut travailler dans deux établissements)
-- ---------------------------------------------------------------------
alter table public.memberships add column if not exists login_no text;
create unique index if not exists memberships_login_key on public.memberships (public.login_key(login_no));

create or replace function public.next_staff_no(p_school uuid, p_role public.app_role) returns text
language plpgsql security definer set search_path = public as $$
declare v_base text; v_type text; n int;
begin
  if p_role not in ('admin', 'teacher') then return null; end if;
  perform pg_advisory_xact_lock(hashtext('staff_no' || p_school));
  select enroll_no, case school_type when 'lycee' then 'LYC' when 'college' then 'COL' when 'superieur' then 'SUP'
    when 'formation_pro' then 'FOR' else 'ECO' end into v_base, v_type from schools where id = p_school;
  select coalesce(max(case when role = 'admin' and login_no ~ '^ADM-[A-Z]+-\d+-\d+$' then 1 else substring(login_no from '(\d+)$')::int end), 0) + 1
    into n from memberships where school_id = p_school and role = p_role and login_no is not null;
  if p_role = 'teacher' then return 'PROF-' || (select code from school_codes where school_id = p_school) || '-' || n; end if;
  return 'ADM-' || v_type || '-' || v_base || case when n > 1 then '-' || n else '' end;
end $$;
revoke all on function public.next_staff_no(uuid, public.app_role) from public, anon, authenticated;

do $$ declare r record; begin
  for r in select id, school_id, role from public.memberships where login_no is null and role in ('admin', 'teacher') order by created_at, id
  loop update public.memberships set login_no = public.next_staff_no(r.school_id, r.role) where id = r.id; end loop;
end $$;

create or replace function public.staff_login_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' or (new.school_id, new.role) is distinct from (old.school_id, old.role) then
    new.login_no := next_staff_no(new.school_id, new.role);
  elsif pg_trigger_depth() = 1 then
    new.login_no := old.login_no; -- personne ne choisit son identifiant
  end if;
  return new;
end $$;
revoke all on function public.staff_login_no() from public, anon, authenticated;
create trigger staff_login_no before insert or update on public.memberships for each row execute function public.staff_login_no();

-- L'établissement change de type : l'identifiant affiché suit, l'ancien continue de fonctionner (login_key ignore le type).
create or replace function public.school_type_login_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  update memberships set login_no = regexp_replace(login_no, '^ADM-[A-Z]+-', 'ADM-' || case new.school_type when 'lycee' then 'LYC'
    when 'college' then 'COL' when 'superieur' then 'SUP' when 'formation_pro' then 'FOR' else 'ECO' end || '-')
  where school_id = new.id and role = 'admin';
  update levels set cycle = guess_cycle(name, new.school_type) where school_id = new.id;
  return null;
end $$;
revoke all on function public.school_type_login_no() from public, anon, authenticated;
create trigger school_type_login_no after update of school_type on public.schools
  for each row when (old.school_type is distinct from new.school_type) execute function public.school_type_login_no();

-- ---------------------------------------------------------------------
-- Plateforme, et comptes ouverts avant les identifiants
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists login_no text;
create unique index if not exists profiles_login_key on public.profiles (public.login_key(login_no));
-- L'adresse e-mail reste acceptée jusqu'à la première connexion avec l'identifiant, pour ne bloquer personne.
alter table public.profiles add column if not exists legacy_login boolean not null default false;
update public.profiles p set legacy_login = true from auth.users u
where u.id = p.id and u.email !~ '(\.invalid|@demo\.ecoleconnect\.test)$';

create or replace function public.platform_login_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_super_admin and new.login_no is null then
    loop
      new.login_no := 'PLT-' || (10000 + floor(random() * 90000))::int;
      exit when not exists (select 1 from profiles where login_no = new.login_no);
    end loop;
  end if;
  return new;
end $$;
revoke all on function public.platform_login_no() from public, anon, authenticated;
create trigger platform_login_no before insert or update of is_super_admin on public.profiles
  for each row execute function public.platform_login_no();
update public.profiles set is_super_admin = true where is_super_admin and login_no is null;

create or replace function public.protect_profile() returns trigger language plpgsql set search_path = public as $$
begin
  if (new.is_super_admin, new.created_by_school, new.login_no, new.legacy_login, new.username)
     is distinct from (old.is_super_admin, old.created_by_school, old.login_no, old.legacy_login, old.username)
     and coalesce(auth.role(), '') <> 'service_role' and current_user <> 'postgres' then
    raise exception 'Modification non autorisée';
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Connexion : retrouve le compte d'un identifiant, seulement si le mot de passe est juste (rien n'est révélé sinon).
-- Résultat : null, ou {"email", "legacy", "ctx"}, où ctx est l'espace à ouvrir : "super", "<établissement>:<rôle>",
-- ou null s'il faut choisir. {"ambiguous": true} si deux parents d'un même élève ont le même mot de passe.
-- ---------------------------------------------------------------------
create or replace function public.login_lookup(p_login text, p_password text)
returns jsonb language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare
  c record; v_key text := login_key(p_login); v_mark text; v_rest text; v_mail text := lower(trim(p_login));
  v_users uuid[]; v_ctx text[]; v_failures integer; v_email text; v_ok uuid[] := '{}'; v_seen uuid[] := '{}'; v_open text[];
begin
  if coalesce(p_password, '') = '' or length(p_password) > 200 or length(p_login) > 120 then return null; end if;
  v_mark := substring(v_key from '^(adm|prof|plt|elv|etu|par)'); v_rest := substr(v_key, length(v_mark) + 1);

  if v_mail like '%@%' then
    select array_agg(p.id), array_agg(null::text) into v_users, v_ctx
    from profiles p join auth.users u on u.id = p.id where p.legacy_login and lower(u.email) = v_mail;
  elsif v_mark = 'plt' then
    select array_agg(p.id), array_agg('super'::text) into v_users, v_ctx from profiles p where login_key(p.login_no) = v_key and p.is_super_admin;
  elsif v_mark in ('adm', 'prof') then
    select array_agg(m.user_id), array_agg(m.school_id || ':' || m.role) into v_users, v_ctx
    from memberships m where login_key(m.login_no) = v_key and m.active;
  elsif v_mark in ('elv', 'etu', 'par') and length(v_rest) > 4 then
    with num as (
      select s.id, s.user_id, s.school_id from school_codes k join students s on s.school_id = k.school_id
      where s.status = 'actif' and k.code = left(v_rest, 4) and login_key(s.matricule) = substr(v_rest, 5)
    ), who as (
      select n.user_id, n.school_id, 'student' as role from num n where v_mark <> 'par'
      union select pa.user_id, n.school_id, 'parent' from num n join student_parents sp on sp.student_id = n.id
        join parents pa on pa.id = sp.parent_id where v_mark = 'par')
    select array_agg(w.user_id), array_agg(w.school_id || ':' || w.role) into v_users, v_ctx
    from who w where exists (select 1 from memberships m where m.user_id = w.user_id and m.school_id = w.school_id and m.role::text = w.role and m.active);
  end if;

  for c in
    select u.id, u.email, u.encrypted_password as hash from auth.users u
    where u.id = any(v_users) and u.encrypted_password is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until < now())
    order by u.id limit 20
  loop
    v_seen := v_seen || c.id;
    -- L'essai est compté avant la vérification : des appels simultanés ne contournent pas la limite.
    insert into login_throttle as l (user_id, failures) values (c.id, 1)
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
  if cardinality(v_ok) = 0 then return null; end if;
  -- Un essai réussi ne compte pas comme un échec pour les autres personnes qui partagent ce numéro.
  update login_throttle set failures = case when user_id = any(v_ok) then 0 else greatest(failures - 1, 0) end where user_id = any(v_seen);
  -- Deux parents d'un même élève ont choisi le même mot de passe : impossible de savoir qui entre.
  if cardinality(v_ok) > 1 then return jsonb_build_object('ambiguous', true); end if;
  if v_mail like '%@%' then return jsonb_build_object('email', v_email, 'legacy', true); end if;
  update profiles set legacy_login = false where id = v_ok[1] and legacy_login;
  select array_agg(distinct x.ctx) into v_open from unnest(v_users, v_ctx) x(usr, ctx) where x.usr = v_ok[1];
  return jsonb_build_object('email', v_email, 'legacy', false, 'ctx', case when cardinality(v_open) = 1 then v_open[1] end);
end $$;
revoke all on function public.login_lookup(text, text) from public;
grant execute on function public.login_lookup(text, text) to anon, authenticated;
create index if not exists students_login_key on public.students (school_id, public.login_key(matricule));

-- Identifiants de la personne connectée, un par espace (un par enfant pour un parent).
create or replace function public.my_login_ids() returns table (login_no text, role text, school_id uuid, label text)
language sql stable security definer set search_path = public as $$
  select p.login_no, 'super', null::uuid, 'Plateforme' from profiles p where p.id = auth.uid() and p.is_super_admin
  union all
  select m.login_no, m.role::text, m.school_id, s.name from memberships m join schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.active and m.role in ('admin', 'teacher')
  union all
  select student_login(s.id), 'student', e.id, e.name from students s join schools e on e.id = s.school_id where s.user_id = auth.uid() and s.status = 'actif'
  union all
  select 'PAR-' || c.code || '-' || s.matricule, 'parent', e.id, s.first_name || ' ' || s.last_name
  from parents pa join student_parents sp on sp.parent_id = pa.id join students s on s.id = sp.student_id join schools e on e.id = s.school_id
    join school_codes c on c.school_id = e.id
  where pa.user_id = auth.uid() and s.status = 'actif' and e.school_type not in ('superieur', 'formation_pro')
$$;
revoke all on function public.my_login_ids() from public, anon;
grant execute on function public.my_login_ids() to authenticated;
