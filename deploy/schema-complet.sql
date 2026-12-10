-- ÉcoleConnect : schéma complet (à coller une seule fois dans Supabase > SQL Editor d'un projet VIDE)
-- Généré à partir de supabase/migrations le 2026-12-09. Aucune donnée de démonstration.

-- ===== 20261208000001_socle.sql =====
-- =====================================================================
-- ÉcoleConnect — Étapes 1 à 3 : rôles, établissements, élèves/enseignants/classes
-- Base PostgreSQL (Supabase). Toute la sécurité d'accès est appliquée
-- dans la base par des règles RLS : même un appel direct à l'API ne peut
-- pas lire les données d'un autre établissement.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.app_role as enum ('admin', 'teacher', 'parent', 'student');
create type public.school_status as enum ('essai', 'actif', 'suspendu');
create type public.person_status as enum ('actif', 'archive');
create type public.gender as enum ('M', 'F');

-- ---------------------------------------------------------------------
-- Formules d'abonnement (gérées par le Super Administrateur)
-- ---------------------------------------------------------------------
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  monthly_price_xof integer,               -- null = tarif personnalisé
  max_students integer,                    -- null = illimité
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.platform_settings (
  id boolean primary key default true check (id),
  trial_days integer not null default 30 check (trial_days between 0 and 365)
);
insert into public.platform_settings default values;

-- ---------------------------------------------------------------------
-- Établissements
-- ---------------------------------------------------------------------
create table public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) >= 2),
  code text not null unique check (code ~ '^[A-Z0-9-]{2,20}$'),
  school_type text not null default 'lycee'
    check (school_type in ('college','lycee','superieur','formation_pro','autre')),
  logo_url text,
  address text,
  city text default 'Dakar',
  country text not null default 'Sénégal',
  phone text,
  email text,
  status public.school_status not null default 'essai',
  plan_id uuid references public.plans(id),
  trial_ends_on date,
  subscription_starts_on date,
  subscription_ends_on date,
  grading_scale numeric(5,2) not null default 20,
  period_type text not null default 'semestre' check (period_type in ('trimestre','semestre')),
  use_ranking boolean not null default true,
  is_demo boolean not null default false,  -- données de démonstration
  created_at timestamptz not null default now()
);

-- Profil d'un utilisateur (1-1 avec auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  username text unique check (username ~ '^[a-z0-9._-]{3,40}$'),
  phone text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- Appartenance d'un utilisateur à un établissement, avec un rôle
create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  staff_title text,          -- Proviseur, Censeur, Secrétariat… (rôle admin)
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (school_id, user_id, role)
);
create index on public.memberships(user_id);

-- Accès exceptionnel du support ÉcoleConnect : autorisé, justifié, limité dans le temps, tracé
create table public.support_access_grants (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  support_user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid not null references auth.users(id),
  reason text not null check (length(trim(reason)) >= 10),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Structure pédagogique (configurable par établissement)
-- ---------------------------------------------------------------------
create table public.academic_years (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  label text not null,                      -- ex : 2026-2027
  starts_on date not null,
  ends_on date not null,
  is_current boolean not null default false,
  check (ends_on > starts_on),
  unique (school_id, label)
);
create unique index one_current_year on public.academic_years(school_id) where is_current;

create table public.levels (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  name text not null,                       -- Seconde, Première, Terminale, Licence 1…
  sort_order integer not null default 0,
  unique (school_id, name)
);

create table public.series (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null,                       -- L, S1, S2, T…
  name text not null,
  unique (school_id, code)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  code text not null,
  name text not null,
  archived boolean not null default false,
  unique (school_id, code)
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id),
  level_id uuid not null references public.levels(id),
  series_id uuid references public.series(id),
  name text not null,                       -- ex : Terminale S2 A
  room text,
  capacity integer check (capacity is null or capacity > 0),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  unique (school_id, academic_year_id, name)
);

-- ---------------------------------------------------------------------
-- Personnes
-- ---------------------------------------------------------------------
create table public.teachers (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  matricule text,
  first_name text not null,
  last_name text not null,
  gender public.gender,
  email text,
  phone text,
  specialty text,
  hired_on date,
  status public.person_status not null default 'actif',
  created_at timestamptz not null default now(),
  unique (school_id, matricule),
  unique (school_id, user_id)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  matricule text not null,
  first_name text not null,
  last_name text not null,
  gender public.gender,
  birth_date date,
  birth_place text,
  address text,
  phone text,
  email text,
  previous_school text,
  medical_notes text,
  status public.person_status not null default 'actif',
  created_at timestamptz not null default now(),
  unique (school_id, matricule),
  unique (school_id, user_id)
);

create table public.parents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  first_name text not null,
  last_name text not null,
  phone text,
  email text,
  profession text,
  created_at timestamptz not null default now(),
  unique (school_id, user_id)
);

create table public.student_parents (
  student_id uuid not null references public.students(id) on delete cascade,
  parent_id uuid not null references public.parents(id) on delete cascade,
  relationship text not null default 'parent', -- père, mère, tuteur…
  primary key (student_id, parent_id)
);

-- Inscriptions / réinscriptions : une ligne par élève et par année (historique scolaire)
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.classes(id),
  academic_year_id uuid not null references public.academic_years(id),
  kind text not null default 'inscription' check (kind in ('inscription','reinscription','transfert')),
  enrolled_on date not null default current_date,
  status text not null default 'actif' check (status in ('actif','termine','abandon')),
  unique (student_id, academic_year_id)
);
create index on public.enrollments(class_id);

-- Matières d'une classe : coefficient + enseignant affecté
create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id),
  teacher_id uuid references public.teachers(id) on delete set null,
  coefficient numeric(4,2) not null default 1 check (coefficient > 0 and coefficient <= 20),
  weekly_hours numeric(4,1),
  unique (class_id, subject_id)
);
create index on public.class_subjects(teacher_id);

-- ---------------------------------------------------------------------
-- Journal d'activité (actions sensibles)
-- ---------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  school_id uuid,                 -- pas de clé étrangère : le journal survit à la suppression
  actor_id uuid,
  action text not null,           -- INSERT / UPDATE / DELETE / SUPPORT_ACCESS…
  entity text not null,
  entity_id uuid,
  details jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_logs(school_id, created_at desc);

-- =====================================================================
-- Cohérence : les objets liés doivent appartenir au même établissement
-- =====================================================================
create or replace function public.check_same_school() returns trigger
language plpgsql as $$
declare v uuid;
begin
  if tg_table_name = 'classes' then
    select school_id into v from public.academic_years where id = new.academic_year_id;
    if v <> new.school_id then raise exception 'Année scolaire d''un autre établissement'; end if;
    select school_id into v from public.levels where id = new.level_id;
    if v <> new.school_id then raise exception 'Niveau d''un autre établissement'; end if;
    if new.series_id is not null then
      select school_id into v from public.series where id = new.series_id;
      if v <> new.school_id then raise exception 'Série d''un autre établissement'; end if;
    end if;
  elsif tg_table_name = 'class_subjects' then
    select school_id into v from public.classes where id = new.class_id;
    if v <> new.school_id then raise exception 'Classe d''un autre établissement'; end if;
    select school_id into v from public.subjects where id = new.subject_id;
    if v <> new.school_id then raise exception 'Matière d''un autre établissement'; end if;
    if new.teacher_id is not null then
      select school_id into v from public.teachers where id = new.teacher_id;
      if v <> new.school_id then raise exception 'Enseignant d''un autre établissement'; end if;
    end if;
  elsif tg_table_name = 'enrollments' then
    select school_id into v from public.students where id = new.student_id;
    if v <> new.school_id then raise exception 'Élève d''un autre établissement'; end if;
    select school_id into v from public.classes where id = new.class_id;
    if v <> new.school_id then raise exception 'Classe d''un autre établissement'; end if;
    select academic_year_id into v from public.classes where id = new.class_id;
    if v <> new.academic_year_id then raise exception 'La classe n''appartient pas à cette année scolaire'; end if;
  elsif tg_table_name = 'student_parents' then
    if (select school_id from public.students where id = new.student_id)
       <> (select school_id from public.parents where id = new.parent_id) then
      raise exception 'Parent et élève de deux établissements différents';
    end if;
  end if;
  return new;
end $$;

create trigger same_school before insert or update on public.classes for each row execute function public.check_same_school();
create trigger same_school before insert or update on public.class_subjects for each row execute function public.check_same_school();
create trigger same_school before insert or update on public.enrollments for each row execute function public.check_same_school();
create trigger same_school before insert or update on public.student_parents for each row execute function public.check_same_school();

-- =====================================================================
-- Fonctions d'autorisation (SECURITY DEFINER pour éviter la récursion RLS)
-- =====================================================================
create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_super_admin from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.has_role(p_school uuid, p_roles public.app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m join public.schools s on s.id = m.school_id
    where m.user_id = auth.uid() and m.school_id = p_school and m.active
      and m.role = any(p_roles) and s.status <> 'suspendu'
  )
$$;

create or replace function public.is_member(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(p_school, array['admin','teacher','parent','student']::public.app_role[])
$$;

create or replace function public.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role(p_school, array['admin']::public.app_role[])
$$;

-- Accès support exceptionnel en cours (lecture seule)
create or replace function public.has_support_access(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_super_admin() and exists (
    select 1 from public.support_access_grants g
    where g.school_id = p_school and g.support_user_id = auth.uid() and g.expires_at > now()
  )
$$;

-- Fiche enseignant de l'utilisateur connecté
create or replace function public.my_teacher_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.id from public.teachers t
  where t.user_id = auth.uid() and t.status = 'actif'
    and public.has_role(t.school_id, array['teacher']::public.app_role[])
$$;

-- Classes où l'utilisateur connecté enseigne
create or replace function public.my_teaching_class_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct cs.class_id from public.class_subjects cs
  where cs.teacher_id in (select public.my_teacher_ids())
$$;

-- Élèves visibles en tant qu'élève (soi-même) ou parent (ses enfants)
create or replace function public.my_family_student_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select s.id from public.students s
  where s.user_id = auth.uid() and public.has_role(s.school_id, array['student']::public.app_role[])
  union
  select sp.student_id from public.student_parents sp
  join public.parents p on p.id = sp.parent_id
  where p.user_id = auth.uid() and public.has_role(p.school_id, array['parent']::public.app_role[])
$$;

-- Élèves des classes de l'enseignant (année en cours)
create or replace function public.my_taught_student_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.student_id from public.enrollments e
  where e.status = 'actif' and e.class_id in (select public.my_teaching_class_ids())
$$;

-- Classes visibles par la famille (classes des enfants / de l'élève)
create or replace function public.my_family_class_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select e.class_id from public.enrollments e where e.student_id in (select public.my_family_student_ids())
$$;

-- =====================================================================
-- Journalisation automatique
-- =====================================================================
create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_school uuid;
  v_id uuid;
  v_row jsonb;
begin
  v_row := to_jsonb(coalesce(new, old));
  v_id := (v_row->>'id')::uuid;
  v_school := case when tg_table_name = 'schools' then v_id else (v_row->>'school_id')::uuid end;
  insert into public.audit_logs(school_id, actor_id, action, entity, entity_id, details)
  values (v_school, auth.uid(), tg_op, tg_table_name, v_id,
    case tg_op
      when 'UPDATE' then jsonb_build_object('avant', to_jsonb(old), 'apres', to_jsonb(new))
      when 'DELETE' then jsonb_build_object('avant', to_jsonb(old))
      else jsonb_build_object('apres', to_jsonb(new)) end);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['schools','memberships','students','teachers','parents','classes','subjects',
                           'class_subjects','enrollments','support_access_grants'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- Création automatique du profil à l'inscription d'un utilisateur
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, username)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''),
          nullif(lower(new.raw_user_meta_data->>'username'), ''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Empêche un utilisateur de se donner lui-même le statut super admin
create or replace function public.protect_profile() returns trigger
language plpgsql as $$
begin
  if new.is_super_admin is distinct from old.is_super_admin
     and coalesce(auth.role(), '') <> 'service_role' and current_user <> 'postgres' then
    raise exception 'Modification non autorisée';
  end if;
  return new;
end $$;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile();

-- =====================================================================
-- Règles de sécurité (RLS)
-- =====================================================================
alter table public.plans enable row level security;
alter table public.platform_settings enable row level security;
alter table public.schools enable row level security;
alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.support_access_grants enable row level security;
alter table public.academic_years enable row level security;
alter table public.levels enable row level security;
alter table public.series enable row level security;
alter table public.subjects enable row level security;
alter table public.classes enable row level security;
alter table public.teachers enable row level security;
alter table public.students enable row level security;
alter table public.parents enable row level security;
alter table public.student_parents enable row level security;
alter table public.enrollments enable row level security;
alter table public.class_subjects enable row level security;
alter table public.audit_logs enable row level security;

-- Formules : lisibles par tout utilisateur connecté, modifiables par le super admin
create policy plans_read on public.plans for select to authenticated using (true);
create policy plans_write on public.plans for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy settings_read on public.platform_settings for select to authenticated using (true);
create policy settings_write on public.platform_settings for update to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Établissements : métadonnées visibles par les membres ; gestion par le super admin ;
-- l'administration peut modifier ses propres informations (pas le statut ni l'abonnement, cf. trigger)
create policy schools_read on public.schools for select to authenticated
  using (public.is_member(id) or public.is_super_admin());
create policy schools_super on public.schools for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy schools_admin_update on public.schools for update to authenticated
  using (public.is_school_admin(id)) with check (public.is_school_admin(id));

create or replace function public.protect_school_billing() returns trigger
language plpgsql as $$
begin
  if not public.is_super_admin() and coalesce(auth.role(), '') <> 'service_role' and current_user <> 'postgres'
     and (new.status, new.plan_id, new.trial_ends_on, new.subscription_starts_on, new.subscription_ends_on, new.code, new.is_demo)
         is distinct from
         (old.status, old.plan_id, old.trial_ends_on, old.subscription_starts_on, old.subscription_ends_on, old.code, old.is_demo) then
    raise exception 'Seul le Super Administrateur peut modifier le statut ou l''abonnement';
  end if;
  return new;
end $$;
create trigger protect_school_billing before update on public.schools
  for each row execute function public.protect_school_billing();

-- Profils : soi-même, l'administration des établissements communs, le super admin
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or public.is_super_admin()
  or exists (select 1 from public.memberships m where m.user_id = profiles.id and public.is_school_admin(m.school_id))
);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Appartenances : chacun voit les siennes ; l'administration gère celles de son établissement
create policy memberships_read on public.memberships for select to authenticated
  using (user_id = auth.uid() or public.is_school_admin(school_id) or public.is_super_admin());
create policy memberships_admin on public.memberships for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy memberships_super on public.memberships for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Accès support : seul le super admin crée/consulte ; l'administration de l'école voit les accès à son école
create policy grants_super on public.support_access_grants for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin() and support_user_id = auth.uid() and granted_by = auth.uid());
create policy grants_school on public.support_access_grants for select to authenticated
  using (public.is_school_admin(school_id));

-- Référentiels de l'établissement : lisibles par les membres, modifiables par l'administration
do $$
declare t text;
begin
  foreach t in array array['academic_years','levels','series','subjects','classes'] loop
    execute format('create policy %1$s_read on public.%1$I for select to authenticated
      using (public.is_member(school_id) or public.has_support_access(school_id))', t);
    execute format('create policy %1$s_admin on public.%1$I for all to authenticated
      using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id))', t);
  end loop;
end $$;

-- Matières de classe : administration, enseignants concernés, familles concernées
create policy class_subjects_read on public.class_subjects for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or class_id in (select public.my_family_class_ids())
);
create policy class_subjects_admin on public.class_subjects for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- Enseignants : l'administration et les collègues ; l'enseignant lui-même
create policy teachers_read on public.teachers for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or public.has_role(school_id, array['teacher']::public.app_role[])
  or id in (select cs.teacher_id from public.class_subjects cs where cs.class_id in (select public.my_family_class_ids()))
);
create policy teachers_admin on public.teachers for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- Élèves : administration ; enseignants pour leurs classes ; parent pour ses enfants ; élève pour lui-même
create policy students_read on public.students for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or id in (select public.my_taught_student_ids())
  or id in (select public.my_family_student_ids())
);
create policy students_admin on public.students for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- Parents
create policy parents_read on public.parents for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id) or user_id = auth.uid()
);
create policy parents_admin on public.parents for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

create policy student_parents_read on public.student_parents for select to authenticated using (
  student_id in (select public.my_family_student_ids())
  or exists (select 1 from public.students s where s.id = student_id
             and (public.is_school_admin(s.school_id) or public.has_support_access(s.school_id)))
);
create policy student_parents_admin on public.student_parents for all to authenticated using (
  exists (select 1 from public.students s where s.id = student_id and public.is_school_admin(s.school_id))
) with check (
  exists (select 1 from public.students s where s.id = student_id and public.is_school_admin(s.school_id))
);

-- Inscriptions
create policy enrollments_read on public.enrollments for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or student_id in (select public.my_family_student_ids())
);
create policy enrollments_admin on public.enrollments for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- Journal : lecture par l'administration de l'établissement ; jamais modifiable via l'API
create policy audit_read on public.audit_logs for select to authenticated
  using (public.is_school_admin(school_id) or (school_id is null and public.is_super_admin()));

-- =====================================================================
-- Statistiques globales pour le Super Administrateur (agrégats, sans données nominatives)
-- =====================================================================
create or replace function public.platform_school_stats()
returns table (school_id uuid, students bigint, teachers bigint, classes bigint, users bigint)
language sql stable security definer set search_path = public as $$
  select s.id,
    (select count(*) from public.students x where x.school_id = s.id and x.status = 'actif'),
    (select count(*) from public.teachers x where x.school_id = s.id and x.status = 'actif'),
    (select count(*) from public.classes x where x.school_id = s.id and not x.archived),
    (select count(distinct m.user_id) from public.memberships m where m.school_id = s.id and m.active)
  from public.schools s
  where public.is_super_admin()
$$;

-- Ouverture d'un accès support tracé (justification obligatoire, 2 h maximum)
create or replace function public.open_support_access(p_school uuid, p_reason text, p_hours integer default 1)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_super_admin() then raise exception 'Non autorisé'; end if;
  if length(trim(coalesce(p_reason,''))) < 10 then raise exception 'Justification trop courte (10 caractères minimum)'; end if;
  insert into public.support_access_grants(school_id, support_user_id, granted_by, reason, expires_at)
  values (p_school, auth.uid(), auth.uid(), p_reason, now() + make_interval(hours => least(greatest(p_hours,1),2)))
  returning id into v_id;
  return v_id;
end $$;

grant execute on all functions in schema public to authenticated;

-- Établissements de l'utilisateur connecté (y compris suspendus, pour afficher un message clair)
create or replace function public.my_schools()
returns table (school_id uuid, school_name text, school_code text, status public.school_status,
               logo_url text, role public.app_role, staff_title text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.code, s.status, s.logo_url, m.role, m.staff_title
  from public.memberships m join public.schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.active
  order by s.name, m.role
$$;
grant execute on function public.my_schools() to authenticated;
revoke execute on all functions in schema public from anon;

-- ===== 20261208000002_comptes.sql =====
-- Recherche d'un compte existant par e-mail (réservé au serveur : rôle service uniquement)
create or replace function public.user_id_by_email(p_email text) returns uuid
language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(p_email) limit 1
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;

-- Nombre d'élèves actifs par classe (respecte RLS via security invoker)
create or replace view public.class_overview with (security_invoker = true) as
select c.id, c.school_id, c.name, c.room, c.capacity, c.archived, c.academic_year_id,
       l.name as level_name, l.sort_order, se.code as series_code,
       (select count(*) from public.enrollments e where e.class_id = c.id and e.status = 'actif') as student_count,
       (select count(*) from public.class_subjects cs where cs.class_id = c.id) as subject_count
from public.classes c
join public.levels l on l.id = c.level_id
left join public.series se on se.id = c.series_id;
grant select on public.class_overview to authenticated;

-- ===== 20261208000003_commercial.sql =====
-- =====================================================================
-- Étape 2 : site commercial, demandes, activation, factures, assistance, onboarding
-- =====================================================================
alter type public.school_status add value if not exists 'expire';

alter table public.schools
  add column if not exists onboarding_step integer not null default 1,
  add column if not exists onboarding_done boolean not null default false;

alter table public.plans
  add column if not exists features jsonb not null default '[]'::jsonb,
  add column if not exists highlighted boolean not null default false,
  add column if not exists sort_order integer not null default 0;

-- Tarifs visibles sur le site public
create policy plans_public on public.plans for select to anon using (active);

-- ---------------------------------------------------------------------
-- Demandes commerciales (site public → Super Admin)
-- ---------------------------------------------------------------------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('demo','inscription','devis','contact')),
  school_name text not null,
  contact_name text not null,
  contact_role text,
  phone text not null,
  email text not null,
  student_count integer,
  school_type text,
  city text,
  plan_code text,
  message text,
  status text not null default 'nouvelle'
    check (status in ('nouvelle','en_attente','demo_programmee','convertie','refusee')),
  demo_at timestamptz,
  internal_notes text,
  school_id uuid references public.schools(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.leads enable row level security;
create policy leads_super on public.leads for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Seule porte d'entrée publique : validation côté base + limitation simple anti-abus
create or replace function public.submit_lead(
  p_kind text, p_school_name text, p_contact_name text, p_contact_role text, p_phone text, p_email text,
  p_student_count integer, p_school_type text, p_city text, p_plan_code text, p_message text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_kind not in ('demo','inscription','devis','contact') then raise exception 'Type de demande invalide'; end if;
  if length(trim(coalesce(p_school_name,''))) < 2 then raise exception 'Nom de l''établissement obligatoire'; end if;
  if length(trim(coalesce(p_contact_name,''))) < 2 then raise exception 'Nom du responsable obligatoire'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if coalesce(p_phone,'') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'Numéro de téléphone invalide'; end if;
  if length(coalesce(p_message,'')) > 3000 then raise exception 'Message trop long'; end if;
  if (select count(*) from public.leads where lower(email) = lower(p_email) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Trop de demandes envoyées. Réessayez plus tard.';
  end if;
  insert into public.leads(kind, school_name, contact_name, contact_role, phone, email, student_count, school_type, city, plan_code, message)
  values (p_kind, trim(p_school_name), trim(p_contact_name), nullif(trim(p_contact_role),''), trim(p_phone), lower(trim(p_email)),
          p_student_count, p_school_type, nullif(trim(p_city),''), p_plan_code, nullif(trim(p_message),''))
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.submit_lead(text,text,text,text,text,text,integer,text,text,text,text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Factures d'abonnement (paiements enregistrés manuellement ; aucun paiement en ligne simulé)
-- ---------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  number text not null unique,
  label text not null,
  period_start date not null,
  period_end date not null,
  amount_xof integer not null check (amount_xof >= 0),
  due_on date not null,
  status text not null default 'a_payer' check (status in ('a_payer','payee','annulee')),
  paid_on date,
  payment_method text check (payment_method in ('especes','virement','cheque','wave','orange_money','autre')),
  payment_reference text,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
alter table public.invoices enable row level security;
create policy invoices_super on public.invoices for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy invoices_school on public.invoices for select to authenticated
  using (public.is_school_admin(school_id));
create sequence public.invoice_seq;

-- ---------------------------------------------------------------------
-- Assistance (tickets établissement → ÉcoleConnect)
-- ---------------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  subject text not null check (length(trim(subject)) >= 3),
  message text not null check (length(trim(message)) >= 5),
  priority text not null default 'normale' check (priority in ('basse','normale','urgente')),
  status text not null default 'ouvert' check (status in ('ouvert','en_cours','resolu')),
  response text,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create policy tickets_super on public.support_tickets for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy tickets_school_read on public.support_tickets for select to authenticated
  using (public.is_school_admin(school_id));
create policy tickets_school_insert on public.support_tickets for insert to authenticated
  with check (public.is_school_admin(school_id) and created_by = auth.uid() and status = 'ouvert' and response is null);

-- Un établissement « expiré » garde l'accès en consultation ; seul « suspendu » bloque (cf. has_role).
-- Passage automatique en « expiré » (à planifier quotidiennement en production via pg_cron).
create or replace function public.refresh_school_statuses() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.schools set status = 'expire'
  where (status = 'essai' and trial_ends_on < current_date)
     or (status = 'actif' and subscription_ends_on < current_date);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.refresh_school_statuses() from public, anon, authenticated;
grant execute on function public.refresh_school_statuses() to service_role;

do $$
declare t text;
begin
  foreach t in array array['leads','invoices','support_tickets'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- ===== 20261208000004_journal_plateforme.sql =====
-- Journal technique du Super Administrateur : uniquement les objets de la plateforme,
-- jamais les données scolaires (élèves, enseignants, notes…).
create policy audit_platform on public.audit_logs for select to authenticated using (
  public.is_super_admin()
  and entity in ('schools','leads','invoices','support_access_grants','support_tickets','plans')
);
create trigger audit after insert or update or delete on public.plans
  for each row execute function public.audit_trigger();

create or replace function public.next_invoice_number() returns text
language sql security definer set search_path = public as $$
  select 'EC-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.invoice_seq')::text, 5, '0')
$$;
revoke execute on function public.next_invoice_number() from public, anon, authenticated;
grant execute on function public.next_invoice_number() to service_role;

-- ===== 20261208000005_identite_ecole.sql =====
-- =====================================================================
-- Identité visuelle par établissement : couleurs et logo
-- =====================================================================
alter table public.schools
  add column brand_primary text not null default '#2563EB'
    check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  add column brand_secondary text not null default '#0B2545'
    check (brand_secondary ~ '^#[0-9A-Fa-f]{6}$');

-- Logo stocké à part (pas de copie dans le journal, pas chargé avec chaque fiche école)
create table public.school_logos (
  school_id uuid primary key references public.schools(id) on delete cascade,
  mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
  data text not null check (length(data) <= 400000), -- base64, ~300 Ko max
  updated_at timestamptz not null default now()
);
alter table public.school_logos enable row level security;
create policy logos_read on public.school_logos for select to authenticated
  using (public.is_member(school_id) or public.is_super_admin());
create policy logos_write on public.school_logos for all to authenticated
  using (public.is_school_admin(school_id) or public.is_super_admin())
  with check (public.is_school_admin(school_id) or public.is_super_admin());

drop function public.my_schools();
create function public.my_schools()
returns table (school_id uuid, school_name text, school_code text, status public.school_status,
               logo_url text, role public.app_role, staff_title text,
               brand_primary text, brand_secondary text, logo_version bigint, school_type text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.code, s.status, s.logo_url, m.role, m.staff_title,
         s.brand_primary, s.brand_secondary, extract(epoch from l.updated_at)::bigint, s.school_type::text
  from public.memberships m join public.schools s on s.id = m.school_id
  left join public.school_logos l on l.school_id = s.id
  where m.user_id = auth.uid() and m.active
  order by s.name, m.role
$$;
revoke execute on function public.my_schools() from public, anon;
grant execute on function public.my_schools() to authenticated;

-- ===== Formules d'abonnement de départ (modifiables ensuite par le Super Administrateur) =====
insert into public.plans (code, name, monthly_price_xof, max_students, sort_order, highlighted, description, features) values
 ('petit','Petit établissement',15000,300,1,false,'Pour les collèges et petits lycées privés.','["Comptes parents et élèves inclus","3 comptes administration","Assistance par e-mail et WhatsApp"]'),
 ('moyen','Établissement moyen',30000,1000,2,true,'Pour la plupart des lycées publics et privés.','["Comptes parents et élèves inclus","10 comptes administration","Assistance par e-mail et WhatsApp","Formation de l''équipe à distance"]'),
 ('grand','Grand établissement',50000,null,3,false,'Pour les grands lycées et instituts.','["Comptes parents et élèves inclus","Comptes administration illimités","Assistance par e-mail et WhatsApp","Formation de l''équipe à distance","Assistance prioritaire"]'),
 ('reseau','Réseau d''établissements',null,null,4,false,'Plusieurs établissements d''un même groupe ou réseau.','["Comptes parents et élèves inclus","Comptes administration illimités","Assistance par e-mail et WhatsApp","Formation de l''équipe à distance","Assistance prioritaire","Formation sur site"]')
on conflict (code) do nothing;

-- ===== 20261209000006_durcissement.sql =====
-- Durcissement des droits (recommandations du conseiller de sécurité Supabase)
-- Aucune fonction n'est appelable sans connexion, sauf l'envoi d'une demande du site.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.submit_lead(text,text,text,text,text,text,integer,text,text,text,text) to anon;
-- Fonctions internes : jamais via l'API
revoke execute on function public.audit_trigger() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.user_id_by_email(text) from authenticated;
revoke execute on function public.refresh_school_statuses() from authenticated;
revoke execute on function public.next_invoice_number() from authenticated;
grant execute on function public.my_schools() to authenticated;

alter function public.protect_profile() set search_path = public;
alter function public.protect_school_billing() set search_path = public;
alter function public.check_same_school() set search_path = public;

-- ===== 20261209000007_cours_distance.sql =====
-- =====================================================================
-- Enseignement à distance : classes virtuelles, présence en ligne,
-- ressources et devoirs rendus en ligne.
-- =====================================================================

-- Élève connecté (son propre dossier uniquement, pas ceux de ses enfants)
create or replace function public.my_student_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select s.id from public.students s
  where s.user_id = auth.uid() and s.status = 'actif'
    and public.has_role(s.school_id, array['student']::public.app_role[])
$$;

-- Classes virtuelles
create table public.online_sessions (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  teacher_id uuid references public.teachers(id) on delete set null,
  title text not null check (length(trim(title)) between 3 and 150),
  starts_at timestamptz not null,
  duration_min integer not null default 60 check (duration_min between 15 and 480),
  meeting_url text not null check (meeting_url ~ '^https://[^\s]+$' and length(meeting_url) <= 500),
  notes text check (length(notes) <= 2000),
  cancelled boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.online_sessions(class_id, starts_at);
create index on public.online_sessions(school_id, starts_at);

-- Présence en ligne : enregistrée quand l'élève clique sur « Rejoindre »
create table public.session_joins (
  session_id uuid not null references public.online_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (session_id, student_id)
);

-- Ressources (cours, documents, liens) et devoirs
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  teacher_id uuid references public.teachers(id) on delete set null,
  kind text not null check (kind in ('ressource','devoir')),
  title text not null check (length(trim(title)) between 3 and 150),
  body text check (length(body) <= 5000),
  link_url text check (link_url is null or (link_url ~ '^https://[^\s]+$' and length(link_url) <= 500)),
  due_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (kind = 'devoir' or due_at is null)
);
create index on public.assignments(class_id, created_at desc);

-- Travaux rendus
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  body text check (length(body) <= 10000),
  link_url text check (link_url is null or (link_url ~ '^https://[^\s]+$' and length(link_url) <= 500)),
  submitted_at timestamptz not null default now(),
  feedback text check (length(feedback) <= 3000),
  feedback_at timestamptz,
  unique (assignment_id, student_id),
  check (coalesce(length(trim(body)), 0) > 0 or link_url is not null)
);

-- Cohérence : tout appartient au même établissement ; l'enseignant enseigne bien dans la classe
create or replace function public.check_distance() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_table_name in ('online_sessions','assignments') then
    if (select school_id from public.classes where id = new.class_id) <> new.school_id then
      raise exception 'Classe d''un autre établissement'; end if;
    if new.subject_id is not null and (select school_id from public.subjects where id = new.subject_id) <> new.school_id then
      raise exception 'Matière d''un autre établissement'; end if;
    if new.teacher_id is not null and (select school_id from public.teachers where id = new.teacher_id) <> new.school_id then
      raise exception 'Enseignant d''un autre établissement'; end if;
  elsif tg_table_name = 'session_joins' then
    if (select school_id from public.online_sessions where id = new.session_id) <> new.school_id
       or (select school_id from public.students where id = new.student_id) <> new.school_id then
      raise exception 'Établissement incohérent'; end if;
  elsif tg_table_name = 'submissions' then
    if (select school_id from public.assignments where id = new.assignment_id) <> new.school_id
       or (select school_id from public.students where id = new.student_id) <> new.school_id then
      raise exception 'Établissement incohérent'; end if;
    if (select kind from public.assignments where id = new.assignment_id) <> 'devoir' then
      raise exception 'On ne rend un travail que pour un devoir'; end if;
    -- L'élève modifie son travail ; l'enseignant ne modifie que l'appréciation
    if tg_op = 'UPDATE' then
      if new.student_id in (select public.my_student_ids()) then
        if (new.feedback, new.feedback_at) is distinct from (old.feedback, old.feedback_at) then
          raise exception 'Seul l''enseignant donne l''appréciation'; end if;
        if old.feedback is not null then raise exception 'Travail déjà corrigé'; end if;
        new.submitted_at := now();
      elsif (new.body, new.link_url, new.student_id, new.assignment_id) is distinct from (old.body, old.link_url, old.student_id, old.assignment_id) then
        raise exception 'Seul l''élève modifie son travail';
      else
        new.feedback_at := case when new.feedback is null then null else now() end;
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger check_distance before insert or update on public.online_sessions for each row execute function public.check_distance();
create trigger check_distance before insert or update on public.assignments for each row execute function public.check_distance();
create trigger check_distance before insert on public.session_joins for each row execute function public.check_distance();
create trigger check_distance before insert or update on public.submissions for each row execute function public.check_distance();

do $$
declare t text;
begin
  foreach t in array array['online_sessions','assignments'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

alter table public.online_sessions enable row level security;
alter table public.session_joins enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;

-- Lecture : administration, enseignants de la classe, élèves et parents de la classe
create policy sessions_read on public.online_sessions for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or class_id in (select public.my_family_class_ids())
);
create policy assignments_read on public.assignments for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or class_id in (select public.my_family_class_ids())
);
-- Écriture : l'administration, ou l'enseignant pour ses propres classes et en son nom
create policy sessions_admin on public.online_sessions for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy sessions_teacher on public.online_sessions for all to authenticated
  using (teacher_id in (select public.my_teacher_ids()) and class_id in (select public.my_teaching_class_ids()))
  with check (teacher_id in (select public.my_teacher_ids()) and class_id in (select public.my_teaching_class_ids()));
create policy assignments_admin on public.assignments for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy assignments_teacher on public.assignments for all to authenticated
  using (teacher_id in (select public.my_teacher_ids()) and class_id in (select public.my_teaching_class_ids()))
  with check (teacher_id in (select public.my_teacher_ids()) and class_id in (select public.my_teaching_class_ids()));

-- Présence : l'élève s'enregistre lui-même, pour une séance de sa classe
create policy joins_student on public.session_joins for insert to authenticated with check (
  student_id in (select public.my_student_ids())
  and session_id in (select id from public.online_sessions where class_id in (select public.my_family_class_ids()) and not cancelled)
);
create policy joins_read on public.session_joins for select to authenticated using (
  public.is_school_admin(school_id)
  or student_id in (select public.my_family_student_ids())
  or session_id in (select id from public.online_sessions where class_id in (select public.my_teaching_class_ids()))
);

-- Travaux rendus
create policy submissions_student on public.submissions for insert to authenticated with check (
  student_id in (select public.my_student_ids())
  and assignment_id in (select id from public.assignments where kind = 'devoir' and class_id in (select public.my_family_class_ids()))
  and feedback is null
);
create policy submissions_student_update on public.submissions for update to authenticated
  using (student_id in (select public.my_student_ids()) and feedback is null)
  with check (student_id in (select public.my_student_ids()));
create policy submissions_teacher_update on public.submissions for update to authenticated
  using (assignment_id in (select id from public.assignments where class_id in (select public.my_teaching_class_ids())))
  with check (assignment_id in (select id from public.assignments where class_id in (select public.my_teaching_class_ids())));
create policy submissions_read on public.submissions for select to authenticated using (
  public.is_school_admin(school_id)
  or student_id in (select public.my_family_student_ids())
  or assignment_id in (select id from public.assignments where class_id in (select public.my_teaching_class_ids()))
);

revoke execute on function public.check_distance() from public, anon, authenticated;
revoke execute on function public.my_student_ids() from public, anon;
grant execute on function public.my_student_ids() to authenticated;

-- ===== 20261210000008_vie_scolaire.sql =====
-- =====================================================================
-- Vie scolaire : emplois du temps, notes, absences et retards,
-- informations et agenda de l'établissement.
-- =====================================================================

-- Matières enseignées par l'enseignant connecté (classe + matière)
create or replace function public.my_teaching_pairs() returns table (class_id uuid, subject_id uuid)
language sql stable security definer set search_path = public as $$
  select cs.class_id, cs.subject_id from public.class_subjects cs
  where cs.teacher_id in (select public.my_teacher_ids())
$$;

-- ---------------------------------------------------------------------
-- Emploi du temps (semaine type)
-- ---------------------------------------------------------------------
create table public.timetable_slots (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  weekday smallint not null check (weekday between 1 and 6),
  starts time not null,
  ends time not null,
  room text check (length(room) <= 40),
  created_at timestamptz not null default now(),
  check (ends > starts)
);
create index on public.timetable_slots(class_id, weekday, starts);
create index on public.timetable_slots(teacher_id);

-- ---------------------------------------------------------------------
-- Notes : évaluations et notes des élèves
-- ---------------------------------------------------------------------
create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid references public.teachers(id) on delete set null,
  title text not null check (length(trim(title)) between 2 and 120),
  eval_date date not null,
  period smallint not null default 1 check (period between 1 and 3),
  out_of numeric(5,2) not null default 20 check (out_of > 0 and out_of <= 100),
  coefficient numeric(4,2) not null default 1 check (coefficient > 0 and coefficient <= 10),
  published boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.evaluations(class_id, eval_date desc);

create table public.grades (
  evaluation_id uuid not null references public.evaluations(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  value numeric(5,2) check (value >= 0),
  status text not null default 'note' check (status in ('note','absent','dispense','non_rendu')),
  comment text check (length(comment) <= 300),
  updated_at timestamptz not null default now(),
  primary key (evaluation_id, student_id),
  check ((status = 'note') = (value is not null))
);
create index on public.grades(student_id);

-- ---------------------------------------------------------------------
-- Absences et retards
-- ---------------------------------------------------------------------
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid references public.classes(id) on delete set null,
  kind text not null check (kind in ('absence','retard')),
  day date not null,
  starts time,
  ends time,
  minutes integer check (minutes between 1 and 240),
  justified boolean not null default false,
  reason text check (length(reason) <= 300),
  family_reason text check (length(family_reason) <= 500),
  family_reason_at timestamptz,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends is null or starts is null or ends > starts),
  check (kind = 'retard' or minutes is null)
);
create index on public.attendance(student_id, day desc);
create index on public.attendance(school_id, day desc);
create unique index attendance_unique_slot on public.attendance(student_id, day, kind, coalesce(starts, '00:00'));

-- ---------------------------------------------------------------------
-- Informations et agenda
-- ---------------------------------------------------------------------
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  audience text not null default 'tous' check (audience in ('tous','familles','enseignants')),
  title text not null check (length(trim(title)) between 3 and 150),
  body text not null check (length(trim(body)) between 1 and 5000),
  published_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);
create index on public.announcements(school_id, published_at desc);

create table public.school_events (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 150),
  description text check (length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text check (length(location) <= 120),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);
create index on public.school_events(school_id, starts_at);

-- ---------------------------------------------------------------------
-- Cohérence : même établissement, note bornée par le barème
-- ---------------------------------------------------------------------
create or replace function public.check_vie_scolaire() returns trigger
language plpgsql set search_path = public as $$
declare v_out numeric; v_class uuid;
begin
  if tg_table_name in ('timetable_slots','evaluations') then
    if (select school_id from public.classes where id = new.class_id) <> new.school_id
       or (select school_id from public.subjects where id = new.subject_id) <> new.school_id then
      raise exception 'Classe ou matière d''un autre établissement'; end if;
    if new.teacher_id is not null and (select school_id from public.teachers where id = new.teacher_id) <> new.school_id then
      raise exception 'Enseignant d''un autre établissement'; end if;
  elsif tg_table_name = 'grades' then
    select out_of, class_id into v_out, v_class from public.evaluations where id = new.evaluation_id and school_id = new.school_id;
    if v_out is null then raise exception 'Évaluation d''un autre établissement'; end if;
    if not exists (select 1 from public.enrollments e where e.student_id = new.student_id and e.class_id = v_class) then
      raise exception 'Élève hors de la classe évaluée'; end if;
    if new.value > v_out then raise exception 'La note dépasse le barème (sur %)', v_out; end if;
    new.updated_at := now();
  elsif tg_table_name = 'attendance' then
    if (select school_id from public.students where id = new.student_id) <> new.school_id then
      raise exception 'Élève d''un autre établissement'; end if;
    if new.class_id is not null and (select school_id from public.classes where id = new.class_id) <> new.school_id then
      raise exception 'Classe d''un autre établissement'; end if;
  elsif tg_table_name in ('announcements','school_events') then
    if new.class_id is not null and (select school_id from public.classes where id = new.class_id) <> new.school_id then
      raise exception 'Classe d''un autre établissement'; end if;
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['timetable_slots','evaluations','grades','attendance','announcements','school_events'] loop
    execute format('create trigger check_vie_scolaire before insert or update on public.%I
                    for each row execute function public.check_vie_scolaire()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
  foreach t in array array['timetable_slots','evaluations','attendance','announcements','school_events'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Règles d'accès
-- ---------------------------------------------------------------------
-- Emploi du temps : lecture par la classe concernée, écriture par l'administration
create policy slots_read on public.timetable_slots for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or teacher_id in (select public.my_teacher_ids())
  or class_id in (select public.my_teaching_class_ids())
  or class_id in (select public.my_family_class_ids())
);
create policy slots_admin on public.timetable_slots for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- Évaluations : la famille ne voit que les évaluations publiées
create policy evaluations_read on public.evaluations for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or (published and class_id in (select public.my_family_class_ids()))
);
create policy evaluations_admin on public.evaluations for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy evaluations_teacher on public.evaluations for all to authenticated
  using (teacher_id in (select public.my_teacher_ids()) and (class_id, subject_id) in (select * from public.my_teaching_pairs()))
  with check (teacher_id in (select public.my_teacher_ids()) and (class_id, subject_id) in (select * from public.my_teaching_pairs()));

-- Notes : chaque famille ne voit que ses propres notes
create policy grades_read on public.grades for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or evaluation_id in (select id from public.evaluations where class_id in (select public.my_teaching_class_ids()))
  or (student_id in (select public.my_family_student_ids())
      and evaluation_id in (select id from public.evaluations where published))
);
create policy grades_admin on public.grades for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy grades_teacher on public.grades for all to authenticated
  using (evaluation_id in (select id from public.evaluations where teacher_id in (select public.my_teacher_ids())))
  with check (evaluation_id in (select id from public.evaluations where teacher_id in (select public.my_teacher_ids())));

-- Absences : la famille lit ; l'enseignant fait l'appel dans ses classes ; l'administration gère
create policy attendance_read on public.attendance for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or student_id in (select public.my_family_student_ids())
  or student_id in (select public.my_taught_student_ids())
);
create policy attendance_admin on public.attendance for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy attendance_teacher_insert on public.attendance for insert to authenticated with check (
  student_id in (select public.my_taught_student_ids()) and recorded_by = auth.uid() and not justified
);
create policy attendance_teacher_delete on public.attendance for delete to authenticated using (
  recorded_by = auth.uid() and student_id in (select public.my_taught_student_ids()) and not justified
);

-- Informations : selon le public visé et la classe
create policy announcements_read on public.announcements for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or (
    published_at <= now()
    and (
      (audience in ('tous','familles') and public.has_role(school_id, array['parent','student']::public.app_role[])
        and (class_id is null or class_id in (select public.my_family_class_ids())))
      or (audience in ('tous','enseignants') and public.has_role(school_id, array['teacher']::public.app_role[])
        and (class_id is null or class_id in (select public.my_teaching_class_ids())))
    )
  )
);
create policy announcements_admin on public.announcements for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

create policy events_read on public.school_events for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or (public.is_member(school_id) and (class_id is null
      or class_id in (select public.my_family_class_ids())
      or class_id in (select public.my_teaching_class_ids())))
);
create policy events_admin on public.school_events for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- ---------------------------------------------------------------------
-- Fonctions pour les familles
-- ---------------------------------------------------------------------
-- Moyenne, note la plus basse et la plus haute de la classe, sans exposer les notes des autres élèves
create or replace function public.evaluation_stats(p_ids uuid[])
returns table (evaluation_id uuid, class_avg numeric, class_min numeric, class_max numeric, graded integer)
language sql stable security definer set search_path = public as $$
  select g.evaluation_id, round(avg(g.value), 2), min(g.value), max(g.value), count(g.value)::int
  from public.grades g join public.evaluations ev on ev.id = g.evaluation_id
  where g.evaluation_id = any(p_ids) and g.status = 'note'
    and (public.is_school_admin(ev.school_id)
         or ev.class_id in (select public.my_teaching_class_ids())
         or (ev.published and ev.class_id in (select public.my_family_class_ids())))
  group by g.evaluation_id
$$;

-- Justification d'une absence par la famille (motif transmis à la vie scolaire)
create or replace function public.justify_attendance(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_reason is null or length(trim(p_reason)) < 3 or length(p_reason) > 500 then
    raise exception 'Motif trop court ou trop long';
  end if;
  update public.attendance set family_reason = trim(p_reason), family_reason_at = now()
  where id = p_id and not justified and student_id in (select public.my_family_student_ids());
  if not found then raise exception 'Absence introuvable ou déjà justifiée'; end if;
end $$;

revoke execute on function public.check_vie_scolaire() from public, anon, authenticated;
revoke execute on function public.my_teaching_pairs() from public, anon;
revoke execute on function public.evaluation_stats(uuid[]) from public, anon;
revoke execute on function public.justify_attendance(uuid, text) from public, anon;
grant execute on function public.my_teaching_pairs() to authenticated;
grant execute on function public.evaluation_stats(uuid[]) to authenticated;
grant execute on function public.justify_attendance(uuid, text) to authenticated;
