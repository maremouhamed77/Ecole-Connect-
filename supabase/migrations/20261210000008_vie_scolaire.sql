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
