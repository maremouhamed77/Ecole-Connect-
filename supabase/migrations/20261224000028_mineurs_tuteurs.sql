-- =====================================================================
-- Élève mineur : son identifiant et son compte ne sont remis qu'à la demande d'un parent ou tuteur.
--   - L'établissement enregistre la demande (qui, comment, quand). Le demandeur est un parent/tuteur déjà rattaché à l'élève.
--   - Sans demande : identifiant non communiqué, compte et nouveau mot de passe refusés par la base.
--   - Mineur : moins de 18 ans. Sans date de naissance, l'élève est considéré comme mineur.
--   - Un élève majeur, ou un étudiant après le bac (pas d'espace parent), n'est pas concerné.
--   - Un compte déjà ouvert continue de fonctionner.
-- Test : web/scripts/test-mineurs.mjs
-- =====================================================================
create table public.student_access_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools (id) on delete cascade,
  student_id uuid not null unique,
  parent_id uuid not null,
  requester text not null,           -- nom et lien de parenté au moment de la demande
  channel text not null check (channel in ('sur place', 'par téléphone', 'par écrit')),
  requested_on date not null default current_date,
  recorded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Le demandeur doit être rattaché à l'élève ; s'il ne l'est plus, sa demande tombe.
  foreign key (student_id, parent_id) references public.student_parents (student_id, parent_id) on delete cascade
);
create index on public.student_access_requests (school_id);
create index on public.student_access_requests (parent_id);
alter table public.student_access_requests enable row level security;
revoke all on public.student_access_requests from public, anon, authenticated;
grant select, insert, delete on public.student_access_requests to authenticated;
create policy student_access_requests_read on public.student_access_requests for select to authenticated
  using (public.is_school_admin(school_id) or public.has_support_access(school_id));
create policy student_access_requests_add on public.student_access_requests for insert to authenticated
  with check (public.is_school_admin(school_id));
create policy student_access_requests_cancel on public.student_access_requests for delete to authenticated
  using (public.is_school_admin(school_id));

-- L'établissement, le demandeur et l'auteur de la saisie viennent de la base, jamais du navigateur.
create function public.student_access_request() returns trigger language plpgsql security definer set search_path = public as $$
begin
  select s.school_id into new.school_id from students s where s.id = new.student_id;
  select p.first_name || ' ' || upper(p.last_name) || ' (' || case sp.relationship when 'parent' then 'parent/tuteur' else sp.relationship end || ')'
    into new.requester from student_parents sp join parents p on p.id = sp.parent_id
    where sp.student_id = new.student_id and sp.parent_id = new.parent_id;
  if new.school_id is null or new.requester is null then
    raise exception 'La demande doit venir d''un parent/tuteur rattaché à l''élève.'; end if;
  if new.requested_on > current_date then raise exception 'La date de la demande est dans le futur.'; end if;
  new.recorded_by := auth.uid();
  return new;
end $$;
revoke all on function public.student_access_request() from public, anon, authenticated;
create trigger student_access_request before insert on public.student_access_requests for each row execute function public.student_access_request();
create trigger audit after insert or delete on public.student_access_requests for each row execute function public.audit_trigger();

-- Vrai si l'identifiant de l'élève attend encore la demande d'un parent/tuteur.
create function public.student_login_withheld(p_student uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select e.school_type not in ('superieur', 'formation_pro')
    and (s.birth_date is null or s.birth_date > current_date - interval '18 years')
    and not exists (select 1 from student_access_requests r where r.student_id = s.id)
  from students s join schools e on e.id = s.school_id where s.id = p_student
$$;
revoke all on function public.student_login_withheld(uuid) from public, anon, authenticated;

-- Identifiants à remettre : celui de l'élève reste vide tant que la demande n'est pas enregistrée.
create or replace function public.family_login_ids(p_school uuid, p_students uuid[])
returns table (student_id uuid, student_no text, parent_no text) language sql stable security definer set search_path = public as $$
  select s.id, case when not student_login_withheld(s.id) then student_login(s.id) end, 'PAR-' || k.code || '-' || s.matricule
  from students s join school_codes k on k.school_id = s.school_id
  where s.school_id = p_school and s.id = any(p_students) and (has_role(p_school, array['admin']::app_role[]) or is_super_admin())
$$;

-- Ouverture du compte (auth.uid() est vide pour les scripts et la démonstration recréée chaque nuit).
create function public.student_account_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and auth.uid() is not null and student_login_withheld(new.id) then
    raise exception 'Élève mineur : enregistrez d''abord la demande d''un parent/tuteur.'; end if;
  return null;
end $$;
revoke all on function public.student_account_guard() from public, anon, authenticated;
create trigger student_account_guard_new after insert on public.students
  for each row when (new.user_id is not null) execute function public.student_account_guard();
create trigger student_account_guard after update of user_id on public.students
  for each row when (new.user_id is distinct from old.user_id) execute function public.student_account_guard();

-- Nouveau mot de passe provisoire : même règle.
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
  if exists (select 1 from public.students s where s.school_id = p_school and s.user_id = p_user and public.student_login_withheld(s.id)) then
    raise exception 'Élève mineur : enregistrez d''abord la demande d''un parent/tuteur.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- ---------------------------------------------------------------------
-- Messagerie : le lien de parenté remplace « parent »
-- ---------------------------------------------------------------------
create or replace function public.message_recipients(p_school uuid, p_side text, p_student uuid default null)
returns table (value text, name text, detail text)
language sql stable security definer set search_path = public as $$
  with sc as (select id, school_type in ('superieur','formation_pro') as adult from schools where id = p_school),
  me as (select t.id from teachers t where p_side = 'enseignant' and t.school_id = p_school and t.id in (select public.my_teacher_ids())),
  kid as (select s.id from students s where p_side = 'eleve' and s.school_id = p_school and s.id in (select public.my_student_ids())),
  adm as (select 1 where p_side = 'administration' and public.is_school_admin(p_school)),
  target as (select s.* from students s where s.id = p_student and s.school_id = p_school and s.status = 'actif'
    and (exists (select 1 from adm) or (exists (select 1 from me) and s.id in (select public.my_taught_student_ids()))))
  select 'administration', 'Administration de l''établissement', null::text
  where (p_side = 'famille' and exists (select 1 from student_parents sp join parents p on p.id = sp.parent_id
      where sp.student_id = p_student and p.user_id = auth.uid() and p.school_id = p_school) and public.has_role(p_school, array['parent']::public.app_role[]))
    or exists (select 1 from kid) or (p_student is null and exists (select 1 from me))
  union all
  select 'enseignant:' || t.id, upper(t.last_name) || ' ' || t.first_name,
    (select string_agg(distinct su.name, ', ') from class_subjects cs join subjects su on su.id = cs.subject_id
      where cs.teacher_id = t.id and (not exists (select 1 from kid) or cs.class_id in (select e.class_id from enrollments e join academic_years y on y.id = e.academic_year_id and y.is_current
        where e.status = 'actif' and e.student_id in (select id from kid))))
  from teachers t join memberships m on m.user_id = t.user_id and m.school_id = t.school_id and m.role = 'teacher' and m.active
  where t.school_id = p_school and t.status = 'actif' and t.id not in (select id from me) and (
    (p_student is null and (exists (select 1 from adm) or exists (select 1 from me)))
    or exists (select 1 from class_subjects cs join enrollments e on e.class_id = cs.class_id and e.status = 'actif'
      join academic_years y on y.id = e.academic_year_id and y.is_current where cs.teacher_id = t.id and e.student_id in (select id from kid)))
  union all
  select 'eleve:' || s.id, upper(s.last_name) || ' ' || s.first_name, case when sc.adult then 'étudiant' else 'élève' end
  from target s cross join sc join memberships m on m.user_id = s.user_id and m.school_id = s.school_id and m.role = 'student' and m.active
  union all
  select 'parent:' || p.id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name), case when coalesce(sp.relationship, 'parent') = 'parent' then 'parent/tuteur' else sp.relationship end
  from target s cross join sc join student_parents sp on sp.student_id = s.id join parents p on p.id = sp.parent_id
  join memberships m on m.user_id = p.user_id and m.school_id = s.school_id and m.role = 'parent' and m.active
  where exists (select 1 from adm) and not sc.adult
$$;

create or replace function public.my_conversations(p_school uuid, p_side text)
returns table (id uuid, subject text, student_name text, other_name text, last_message_at timestamptz, excerpt text, unread bigint)
language sql stable security definer set search_path = public as $$
  with mine as (
    select c.*, p_side in ('famille','eleve') or (p_side = 'enseignant' and c.from_role = 'enseignant' and c.family_user_id = auth.uid()) as first
    from conversations c where c.school_id = p_school and case p_side
      when 'famille' then c.from_role = 'parent' and c.family_user_id = auth.uid() and public.has_role(p_school, array['parent']::public.app_role[])
      when 'eleve' then c.from_role = 'eleve' and c.family_user_id = auth.uid() and public.has_role(p_school, array['student']::public.app_role[])
      when 'enseignant' then c.teacher_id in (select public.my_teacher_ids())
        or (c.from_role = 'enseignant' and c.family_user_id = auth.uid() and public.has_role(p_school, array['teacher']::public.app_role[]))
      when 'administration' then c.recipient = 'administration' and public.is_school_admin(p_school) else false end)
  select c.id, c.subject, case when c.from_role = 'parent' then s.first_name || ' ' || upper(s.last_name) end,
    case when c.first and c.recipient = 'administration' then 'Administration'
      when c.first then coalesce((select t.first_name || ' ' || upper(t.last_name) from teachers t where t.id = c.teacher_id), 'Enseignant')
      else c.family_name || case c.from_role when 'parent' then ' (' || coalesce((select sp.relationship from student_parents sp join parents p on p.id = sp.parent_id
          where sp.student_id = c.student_id and p.user_id = c.family_user_id and sp.relationship <> 'parent' limit 1), 'parent/tuteur') || ')' when 'enseignant' then ' (enseignant)'
        else case when sc.school_type in ('superieur','formation_pro') then ' (étudiant)' else ' (élève)' end end end,
    c.last_message_at, (select left(m.body, 120) from messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*) from messages m where m.conversation_id = c.id and m.sender_side = case when c.first then 'ecole' else 'famille' end
      and m.created_at > coalesce((select r.read_at from conversation_reads r where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity'))
  from mine c join schools sc on sc.id = c.school_id left join students s on s.id = c.student_id
  order by c.last_message_at desc limit 200
$$;
