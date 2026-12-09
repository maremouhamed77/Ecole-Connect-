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
