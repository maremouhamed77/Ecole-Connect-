-- =====================================================================
-- Actions conseillées pour les élèves à suivre : la matière concernée, et le conseil auquel répond une action notée.
-- Les conseils eux-mêmes sont des règles lisibles dans web/src/lib/conseils.ts. L'administration décide toujours.
-- Tests : web/scripts/test-administration.mjs et web/scripts/test-conseils.mjs
-- =====================================================================

-- Conseil suivi (« soutien », « rencontre »…), pour ne pas le proposer de nouveau. Vide : action libre.
alter table public.student_followups add column advice text check (advice ~ '^[a-z_]{2,30}$');

-- Notes par matière d'élèves de l'école, sur les mêmes périodes que student_alerts :
-- moyenne de la période en cours (élève et classe), 45 derniers jours et avant.
create function public.student_subjects(p_school uuid, p_students uuid[])
returns table (student_id uuid, subject text, teacher text, average numeric, class_average numeric, recent_avg numeric, previous_avg numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare today date := (now() at time zone 'Africa/Dakar')::date;
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if coalesce(cardinality(p_students), 0) > 100 then raise exception '100 élèves au maximum'; end if;
  return query
  with roster as (
    select e.student_id as sid, e.class_id as cid
    from enrollments e join academic_years y on y.id = e.academic_year_id and y.is_current
    join students s on s.id = e.student_id and s.status = 'actif'
    where e.school_id = p_school and e.status = 'actif'
  ), g as (
    select ro.sid, ro.cid, ev.subject_id as sub, ev.period as p, ev.eval_date > today - 45 as recent,
           gr.value * 20 / ev.out_of as v, ev.coefficient as w, max(ev.period) over (partition by ro.cid) as lastp
    from roster ro join evaluations ev on ev.class_id = ro.cid and ev.published and ev.eval_date <= today
    join grades gr on gr.evaluation_id = ev.id and gr.student_id = ro.sid and gr.status = 'note'
    where ro.cid in (select r2.cid from roster r2 where r2.sid = any(p_students))
  ), m as (
    select sid, cid, sub,
      sum(v * w) filter (where p = lastp) / nullif(sum(w) filter (where p = lastp), 0) as a,
      sum(v * w) filter (where recent) / nullif(sum(w) filter (where recent), 0) as a1,
      sum(v * w) filter (where not recent) / nullif(sum(w) filter (where not recent), 0) as a0
    from g group by 1, 2, 3
  ), cm as (select cid, sub, avg(a) as a from m group by 1, 2)
  select m.sid, su.name, nullif(trim(concat_ws(' ', te.first_name, te.last_name)), ''),
         round(m.a, 2), round(cm.a, 2), round(m.a1, 2), round(m.a0, 2)
  from m join cm on cm.cid = m.cid and cm.sub = m.sub join subjects su on su.id = m.sub
  left join class_subjects cs on cs.class_id = m.cid and cs.subject_id = m.sub left join teachers te on te.id = cs.teacher_id
  where m.sid = any(p_students) order by m.sid, su.name;
end $$;
revoke all on function public.student_subjects(uuid, uuid[]) from public, anon;
grant execute on function public.student_subjects(uuid, uuid[]) to authenticated;
