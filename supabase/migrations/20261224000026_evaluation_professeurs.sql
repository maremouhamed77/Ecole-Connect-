-- =====================================================================
-- Évaluation des professeurs par leurs élèves, pendant une période ouverte par l'administration ou le Super Admin.
-- L'élève donne de 1 à 5 étoiles à chaque professeur, avec une justification obligatoire.
-- Anonymat : la réponse ne porte ni élève, ni classe, ni date. Une table à part note seulement qui a déjà répondu,
-- pour empêcher un double envoi ; aucun écran ni aucune fonction ne la montre à l'école.
-- Résultats : direction de l'école seulement, après la clôture, à partir de 5 réponses par professeur.
-- Tout passe par les fonctions ci-dessous : les tables n'ont aucune règle de lecture.
-- Tests : web/scripts/test-evaluations.mjs
-- =====================================================================
create table public.teacher_surveys (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  title text not null check (length(trim(title)) between 2 and 80),
  opens_on date not null,
  closes_on date not null,
  closed_at timestamptz,                              -- clôture avant la date prévue
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (closes_on >= opens_on)
);
create index on public.teacher_surveys(school_id, opens_on desc);
create index on public.teacher_surveys(academic_year_id);

create table public.teacher_survey_answers (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.teacher_surveys(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  stars smallint not null check (stars between 1 and 5),
  reason text not null check (length(trim(reason)) between 10 and 500)
);
create index on public.teacher_survey_answers(survey_id, teacher_id);
create index on public.teacher_survey_answers(teacher_id);

create table public.teacher_survey_votes (
  survey_id uuid not null references public.teacher_surveys(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  primary key (survey_id, student_id, teacher_id)
);
create index on public.teacher_survey_votes(student_id);
create index on public.teacher_survey_votes(teacher_id);

alter table public.teacher_surveys enable row level security;
alter table public.teacher_survey_answers enable row level security;
alter table public.teacher_survey_votes enable row level security;
revoke all on public.teacher_surveys, public.teacher_survey_answers, public.teacher_survey_votes from anon, authenticated;
-- Le journal garde qui a ouvert, prolongé ou clôturé. Rien n'est journalisé sur les réponses ni sur les votants.
create trigger audit after insert or update on public.teacher_surveys for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- Fonctions internes
-- ---------------------------------------------------------------------
create function public.can_manage_surveys(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_school_admin(p_school) or public.is_super_admin()
$$;

create function public.survey_phase(s public.teacher_surveys) returns text
language sql stable set search_path = public as $$
  select case when s.closed_at is not null and (s.closed_at at time zone 'Africa/Dakar')::date < s.opens_on then 'annulee'
    when s.closed_at is not null or s.closes_on < (now() at time zone 'Africa/Dakar')::date then 'close'
    when s.opens_on > (now() at time zone 'Africa/Dakar')::date then 'prevue' else 'ouverte' end
$$;

-- Qui évalue qui : chaque élève inscrit, les professeurs affectés à une matière de sa classe.
create function public.survey_pairs(p_survey uuid)
returns table (student_id uuid, class_id uuid, teacher_id uuid, subjects text)
language sql stable security definer set search_path = public as $$
  select e.student_id, e.class_id, t.id, string_agg(distinct su.name, ', ')
  from teacher_surveys v
  join enrollments e on e.academic_year_id = v.academic_year_id and e.school_id = v.school_id and e.status = 'actif'
  join students s on s.id = e.student_id and s.status = 'actif'
  join class_subjects cs on cs.class_id = e.class_id
  join teachers t on t.id = cs.teacher_id and t.status = 'actif'
  join subjects su on su.id = cs.subject_id
  where v.id = p_survey group by 1, 2, 3
$$;

-- ---------------------------------------------------------------------
-- Administration et Super Admin : ouvrir, modifier, prolonger, clôturer
-- ---------------------------------------------------------------------
create function public.save_teacher_survey(p_school uuid, p_title text, p_opens date, p_closes date, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare cur teacher_surveys; v_year uuid; today date := (now() at time zone 'Africa/Dakar')::date;
begin
  if not public.can_manage_surveys(p_school) then raise exception 'Action non autorisée'; end if;
  perform pg_advisory_xact_lock(hashtext('surveys' || p_school::text));
  if coalesce(length(trim(p_title)), 0) not between 2 and 80 then raise exception 'Donnez un nom de 2 à 80 caractères'; end if;
  if p_opens is null or p_closes is null or p_closes < p_opens then raise exception 'La fin doit être après le début'; end if;
  if p_closes < today then raise exception 'La date de fin est déjà passée'; end if;
  if p_id is not null then
    select * into cur from teacher_surveys where id = p_id and school_id = p_school for update;
    if cur.id is null then raise exception 'Évaluation introuvable'; end if;
    if public.survey_phase(cur) not in ('prevue', 'ouverte') then raise exception 'Cette évaluation est close : elle ne peut plus être modifiée'; end if;
    if public.survey_phase(cur) = 'ouverte' and p_opens <> cur.opens_on then
      raise exception 'L''évaluation a commencé : seuls son nom et sa date de fin peuvent changer'; end if;
  elsif p_opens < today then raise exception 'La date de début est déjà passée'; end if;
  if exists (select 1 from teacher_surveys s where s.school_id = p_school and s.id is distinct from p_id
    and public.survey_phase(s) in ('prevue', 'ouverte') and s.opens_on <= p_closes and s.closes_on >= p_opens) then
    raise exception 'Une autre évaluation est déjà prévue à ces dates'; end if;
  if p_id is not null then
    update teacher_surveys set title = trim(p_title), opens_on = p_opens, closes_on = p_closes where id = p_id;
    return p_id;
  end if;
  select id into v_year from academic_years where school_id = p_school and is_current;
  if v_year is null then raise exception 'Aucune année scolaire en cours'; end if;
  insert into teacher_surveys (school_id, academic_year_id, title, opens_on, closes_on, created_by)
  values (p_school, v_year, trim(p_title), p_opens, p_closes, auth.uid()) returning id into p_id;
  return p_id;
end $$;

-- Définitif : les résultats deviennent visibles, rouvrir permettrait de deviner les réponses ajoutées ensuite.
create function public.close_teacher_survey(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare cur teacher_surveys;
begin
  select * into cur from teacher_surveys where id = p_id for update;
  if cur.id is null or not public.can_manage_surveys(cur.school_id) then raise exception 'Action non autorisée'; end if;
  if public.survey_phase(cur) not in ('prevue', 'ouverte') then raise exception 'Cette évaluation est déjà close'; end if;
  update teacher_surveys set closed_at = now() where id = p_id;
end $$;

-- Liste et participation. Des nombres seulement, jamais qui a répondu.
create function public.teacher_survey_list(p_school uuid)
returns table (id uuid, title text, opens_on date, closes_on date, closed_at timestamptz, phase text, students int, respondents int, answers int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_manage_surveys(p_school) then raise exception 'Action non autorisée'; end if;
  return query select s.id, s.title, s.opens_on, s.closes_on, s.closed_at, public.survey_phase(s),
    (select count(distinct p.student_id)::int from public.survey_pairs(s.id) p),
    (select count(distinct v.student_id)::int from teacher_survey_votes v where v.survey_id = s.id),
    (select count(*)::int from teacher_survey_answers a where a.survey_id = s.id)
  from teacher_surveys s where s.school_id = p_school order by s.opens_on desc, s.created_at desc;
end $$;

create function public.teacher_survey_participation(p_id uuid)
returns table (class_id uuid, class_name text, students int, respondents int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from teacher_surveys s where s.id = p_id and public.can_manage_surveys(s.school_id)) then raise exception 'Action non autorisée'; end if;
  return query with p as (select distinct sp.student_id as sid, sp.class_id as cid from public.survey_pairs(p_id) sp)
  select c.id, c.name, count(*)::int, (count(*) filter (where exists (select 1 from teacher_survey_votes v where v.survey_id = p_id and v.student_id = p.sid)))::int
  from p join classes c on c.id = p.cid join levels l on l.id = c.level_id group by c.id, l.sort_order order by l.sort_order, c.name;
end $$;

-- Résultats par professeur. Moins de 5 réponses : ni moyenne ni justification, on pourrait reconnaître un élève.
create function public.teacher_survey_results(p_id uuid)
returns table (teacher_id uuid, first_name text, last_name text, gender public.gender, subjects text, students int, answers int, average numeric, spread int[], reasons jsonb)
language plpgsql stable security definer set search_path = public as $$
declare s teacher_surveys;
begin
  select * into s from teacher_surveys where id = p_id;
  if s.id is null or not public.is_school_admin(s.school_id) then raise exception 'Action non autorisée'; end if;
  if public.survey_phase(s) <> 'close' then raise exception 'Les résultats s''affichent après la clôture'; end if;
  return query
  with exp as (select p.teacher_id as tid, count(distinct p.student_id)::int as n from public.survey_pairs(p_id) p group by 1),
  sub as (select cs.teacher_id as tid, string_agg(distinct su.name, ', ') as names from class_subjects cs join classes c on c.id = cs.class_id and c.academic_year_id = s.academic_year_id
    join subjects su on su.id = cs.subject_id where cs.school_id = s.school_id group by 1),
  a as (select x.teacher_id as tid, count(*)::int as n, round(avg(x.stars), 1) as m,
      array[count(*) filter (where x.stars = 1), count(*) filter (where x.stars = 2), count(*) filter (where x.stars = 3), count(*) filter (where x.stars = 4), count(*) filter (where x.stars = 5)]::int[] as d,
      jsonb_agg(jsonb_build_object('stars', x.stars, 'reason', x.reason) order by x.stars, md5(x.id::text)) as r  -- jamais dans l'ordre d'arrivée
    from teacher_survey_answers x where x.survey_id = p_id group by 1)
  select t.id, t.first_name, t.last_name, t.gender, sub.names, coalesce(exp.n, 0), coalesce(a.n, 0),
    case when a.n >= 5 then a.m end, case when a.n >= 5 then a.d end, case when a.n >= 5 then a.r end
  from teachers t left join exp on exp.tid = t.id left join a on a.tid = t.id left join sub on sub.tid = t.id
  where t.school_id = s.school_id and (exp.n > 0 or a.n > 0) order by t.last_name, t.first_name, t.id;
end $$;

-- ---------------------------------------------------------------------
-- Élève
-- ---------------------------------------------------------------------
create function public.my_teacher_survey()
returns table (survey_id uuid, school_id uuid, title text, closes_on date, teacher_id uuid, first_name text, last_name text, gender public.gender, subjects text, done boolean)
language sql stable security definer set search_path = public as $$
  select s.id, s.school_id, s.title, s.closes_on, t.id, t.first_name, t.last_name, t.gender, p.subjects,
    exists (select 1 from teacher_survey_votes v where v.survey_id = s.id and v.student_id = p.student_id and v.teacher_id = t.id)
  from students me join teacher_surveys s on s.school_id = me.school_id and public.survey_phase(s) = 'ouverte'
  cross join lateral public.survey_pairs(s.id) p join teachers t on t.id = p.teacher_id
  where me.id in (select public.my_student_ids()) and p.student_id = me.id order by p.subjects, t.last_name, t.id
$$;

create function public.answer_teacher_survey(p_survey uuid, p_teacher uuid, p_stars int, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare s teacher_surveys; v_student uuid; v_reason text := trim(coalesce(p_reason, ''));
begin
  select * into s from teacher_surveys where id = p_survey for share;  -- pas de réponse pendant la clôture
  select p.student_id into v_student from public.survey_pairs(p_survey) p
    where p.teacher_id = p_teacher and p.student_id in (select public.my_student_ids());
  if s.id is null or v_student is null then raise exception 'Vous ne pouvez évaluer que vos professeurs'; end if;
  if public.survey_phase(s) <> 'ouverte' then raise exception 'L''évaluation n''est pas ouverte'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'Choisissez de 1 à 5 étoiles'; end if;
  if length(v_reason) < 10 then raise exception 'Justifiez votre note en une phrase au moins (10 caractères)'; end if;
  if length(v_reason) > 500 then raise exception 'La justification fait 500 caractères au maximum'; end if;
  begin
    insert into teacher_survey_votes (survey_id, student_id, teacher_id) values (p_survey, v_student, p_teacher);
  exception when unique_violation then raise exception 'Vous avez déjà évalué ce professeur'; end;
  insert into teacher_survey_answers (survey_id, teacher_id, stars, reason) values (p_survey, p_teacher, p_stars, v_reason);
end $$;

-- ---------------------------------------------------------------------
-- Démonstration : données fictives, remises à zéro chaque nuit avec le reste
-- ---------------------------------------------------------------------
create function public.demo_surveys(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare yr uuid; past uuid; today date := (now() at time zone 'Africa/Dakar')::date;
begin
  if not exists (select 1 from schools where id = p_school and code like 'DEMO%') or exists (select 1 from teacher_surveys where school_id = p_school) then return; end if;
  select id into yr from academic_years where school_id = p_school and is_current;
  if yr is null then return; end if;
  insert into teacher_surveys (school_id, academic_year_id, title, opens_on, closes_on) values (p_school, yr, 'Début d''année', today - 45, today - 31) returning id into past;
  insert into teacher_surveys (school_id, academic_year_id, title, opens_on, closes_on) values (p_school, yr, 'Premier trimestre', today - 2, today + 12);
  insert into teacher_survey_votes (survey_id, student_id, teacher_id)
  select past, p.student_id, p.teacher_id from public.survey_pairs(past) p where hashtext(p.student_id::text || p.teacher_id::text) & 7 > 0;
  insert into teacher_survey_answers (survey_id, teacher_id, stars, reason)
  select past, x.teacher_id, x.n, (array['Je ne comprends pas les cours et je n''ose pas poser de questions.','Le cours va trop vite, il faudrait plus d''exercices.',
    'Le cours est correct mais j''aimerais plus d''exemples.','Les explications sont claires et les corrections utiles.','Très bon professeur, toujours disponible pour aider.'])[x.n]
  from (select v.teacher_id, (array[2,3,3,4,4,5,5,4])[1 + (hashtext(v.student_id::text || v.teacher_id::text || 'n') & 7)] as n from teacher_survey_votes v where v.survey_id = past) x;
end $$;

alter function public.demo_modules(uuid) rename to demo_modules_dossiers;
create function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.demo_modules_dossiers(p_school);
  perform public.demo_surveys(p_school);
end $$;
select public.demo_surveys(id) from public.schools where code = 'DEMO-LYC';

-- ---------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.can_manage_surveys(uuid), public.survey_phase(public.teacher_surveys), public.survey_pairs(uuid),
  public.demo_surveys(uuid), public.demo_modules(uuid), public.demo_modules_dossiers(uuid) from public, anon, authenticated;
grant execute on function public.demo_modules(uuid), public.demo_surveys(uuid) to service_role;
do $$
declare f text;
begin
  foreach f in array array['save_teacher_survey(uuid, text, date, date, uuid)','close_teacher_survey(uuid)','teacher_survey_list(uuid)',
    'teacher_survey_participation(uuid)','teacher_survey_results(uuid)','my_teacher_survey()','answer_teacher_survey(uuid, uuid, int, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
