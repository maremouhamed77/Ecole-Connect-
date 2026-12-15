-- =====================================================================
-- Civilité (Monsieur / Madame) et délégués de classe
-- =====================================================================

-- Civilité : on salue les adultes par « Monsieur / Madame + nom de famille »
alter table public.profiles add column if not exists civility text check (civility in ('M','Mme'));
alter table public.parents add column if not exists civility text check (civility in ('M','Mme'));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, username, civility)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''),
          nullif(lower(new.raw_user_meta_data->>'username'), ''),
          case when new.raw_user_meta_data->>'civility' in ('M','Mme') then new.raw_user_meta_data->>'civility' end);
  return new;
end $$;

-- Délégués et responsables de classe (désignés par l'administration ou un enseignant de la classe)
create table if not exists public.class_delegates (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  title text not null default 'Délégué' check (title in ('Délégué','Délégué suppléant','Responsable de classe')),
  created_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index if not exists class_delegates_student on public.class_delegates(student_id);

create or replace function public.check_delegate() returns trigger
language plpgsql set search_path = public as $$
begin
  if (select school_id from public.classes where id = new.class_id) <> new.school_id
     or (select school_id from public.students where id = new.student_id) <> new.school_id then
    raise exception 'Établissement incohérent'; end if;
  if not exists (select 1 from public.enrollments e where e.class_id = new.class_id and e.student_id = new.student_id) then
    raise exception 'Cet élève n''est pas inscrit dans cette classe'; end if;
  return new;
end $$;
drop trigger if exists check_delegate on public.class_delegates;
create trigger check_delegate before insert or update on public.class_delegates for each row execute function public.check_delegate();
revoke execute on function public.check_delegate() from public, anon, authenticated;

alter table public.class_delegates enable row level security;
drop policy if exists delegates_read on public.class_delegates;
create policy delegates_read on public.class_delegates for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids())
  or class_id in (select public.my_family_class_ids())
);
drop policy if exists delegates_write on public.class_delegates;
create policy delegates_write on public.class_delegates for all to authenticated
  using (public.is_school_admin(school_id) or class_id in (select public.my_teaching_class_ids()))
  with check (public.is_school_admin(school_id) or class_id in (select public.my_teaching_class_ids()));

-- Classes dont l'utilisateur (élève) est délégué
create or replace function public.my_delegate_class_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select d.class_id from public.class_delegates d where d.student_id in (select public.my_student_ids())
$$;
revoke execute on function public.my_delegate_class_ids() from public, anon;
grant execute on function public.my_delegate_class_ids() to authenticated;

-- Devoirs saisis par un délégué pour le compte d'un enseignant de la classe
alter table public.assignments add column if not exists delegate_id uuid references public.students(id) on delete set null;

drop policy if exists assignments_delegate_insert on public.assignments;
create policy assignments_delegate_insert on public.assignments for insert to authenticated with check (
  kind = 'devoir'
  and class_id in (select public.my_delegate_class_ids())
  and delegate_id in (select public.my_student_ids())
  and created_by = auth.uid()
  and teacher_id is not null and subject_id is not null
  and exists (select 1 from public.class_subjects cs
              where cs.class_id = assignments.class_id and cs.subject_id = assignments.subject_id and cs.teacher_id = assignments.teacher_id)
);
drop policy if exists assignments_delegate_update on public.assignments;
create policy assignments_delegate_update on public.assignments for update to authenticated
  using (created_by = auth.uid() and delegate_id in (select public.my_student_ids()) and class_id in (select public.my_delegate_class_ids()))
  with check (
    kind = 'devoir' and created_by = auth.uid()
    and delegate_id in (select public.my_student_ids()) and class_id in (select public.my_delegate_class_ids())
    and exists (select 1 from public.class_subjects cs
                where cs.class_id = assignments.class_id and cs.subject_id = assignments.subject_id and cs.teacher_id = assignments.teacher_id)
  );
drop policy if exists assignments_delegate_delete on public.assignments;
create policy assignments_delegate_delete on public.assignments for delete to authenticated
  using (created_by = auth.uid() and delegate_id in (select public.my_student_ids()) and class_id in (select public.my_delegate_class_ids()));
