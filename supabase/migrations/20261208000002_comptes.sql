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
