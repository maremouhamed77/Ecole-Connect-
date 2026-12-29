-- =====================================================================
-- Ce que l'administration tire de sa base : élèves à suivre, documents officiels, heures des vacataires.
-- Tout est réservé à l'administration de l'école. Tests : web/scripts/test-administration.mjs
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ÉLÈVES À SUIVRE
-- Pas de score : chaque signalement donne ses raisons chiffrées, et une personne décide de la suite.
-- ---------------------------------------------------------------------
-- Seuils de l'école (absents de la table = valeurs par défaut)
create table public.followup_rules (
  school_id uuid primary key references public.schools(id) on delete cascade,
  absence_days smallint not null default 3 check (absence_days between 1 and 30),   -- jours d'absence sur 30 jours
  lates smallint not null default 4 check (lates between 1 and 60),                 -- retards sur 30 jours
  drop_points numeric(3,1) not null default 3 check (drop_points between 1 and 10), -- baisse de moyenne, en points sur 20
  low_average numeric(3,1) not null default 8 check (low_average between 1 and 15)  -- moyenne de la période
);

-- Ce que l'école a fait pour un élève. « cloture » : rien de plus à faire jusqu'à snooze_until.
create table public.student_followups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  action text not null check (action in ('appel','rencontre','message','note','cloture')),
  note text check (length(note) <= 1000),
  snooze_until date,
  created_by uuid references auth.users(id) on delete set null,
  created_name text,
  created_at timestamptz not null default now(),
  check ((action = 'cloture') = (snooze_until is not null))
);
create index on public.student_followups(student_id, created_at desc);
create index on public.student_followups(school_id);

create function public.check_followup() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select school_id from students where id = new.student_id) is distinct from new.school_id then
    raise exception 'Élève d''un autre établissement'; end if;
  -- L'auteur et la date viennent du compte connecté, jamais du formulaire
  if auth.uid() is not null then
    new.created_by := auth.uid();
    new.created_name := (select nullif(full_name, '') from profiles where id = auth.uid());
    new.created_at := now();
  end if;
  return new;
end $$;
create trigger check_followup before insert on public.student_followups for each row execute function public.check_followup();

alter table public.followup_rules enable row level security;
alter table public.student_followups enable row level security;
create policy followup_rules_admin on public.followup_rules for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy followups_read on public.student_followups for select to authenticated using (public.is_school_admin(school_id));
create policy followups_add on public.student_followups for insert to authenticated with check (public.is_school_admin(school_id));
create policy followups_remove on public.student_followups for delete to authenticated
  using (public.is_school_admin(school_id) and created_by = auth.uid());

-- Élèves qui dépassent au moins un seuil, avec les chiffres qui l'expliquent.
-- p_student : un seul élève, toujours rendu, même sans signalement (fiche de l'élève).
create function public.student_alerts(p_school uuid, p_student uuid default null)
returns table (student_id uuid, first_name text, last_name text, matricule text, class_id uuid, class_name text,
  absence_days int, unjustified_days int, absence_days_before int, lates int,
  average numeric, period int, recent_avg numeric, previous_avg numeric, class_recent numeric, class_previous numeric, reasons text[])
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare r followup_rules; today date := (now() at time zone 'Africa/Dakar')::date;
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  select * into r from followup_rules f where f.school_id = p_school;
  return query
  with roster as (
    select s.id as sid, s.first_name as fn, s.last_name as ln, s.matricule as mat, c.id as cid, c.name as cname
    from enrollments e join academic_years y on y.id = e.academic_year_id and y.is_current
    join students s on s.id = e.student_id and s.status = 'actif' join classes c on c.id = e.class_id
    where e.school_id = p_school and e.status = 'actif'
      and (p_student is null or c.id = (select e2.class_id from enrollments e2 join academic_years y2 on y2.id = e2.academic_year_id and y2.is_current
                                        where e2.student_id = p_student and e2.status = 'actif'))
  ), att as (
    select a.student_id as sid,
      count(distinct a.day) filter (where a.kind = 'absence' and a.day > today - 30) as d,
      count(distinct a.day) filter (where a.kind = 'absence' and a.day > today - 30 and not a.justified) as nj,
      count(distinct a.day) filter (where a.kind = 'absence' and a.day <= today - 30) as before,
      count(*) filter (where a.kind = 'retard' and a.day > today - 30) as l
    from attendance a where a.school_id = p_school and a.day > today - 60 and a.day <= today group by 1
  ), g as (
    select ro.sid, ro.cid, ev.subject_id as sub, ev.period as p, ev.eval_date > today - 45 as recent,
           gr.value * 20 / ev.out_of as v, ev.coefficient as w, max(ev.period) over (partition by ro.cid) as lastp,
           coalesce(cs.coefficient, 1) as k
    from roster ro join evaluations ev on ev.class_id = ro.cid and ev.published and ev.eval_date <= today
    join grades gr on gr.evaluation_id = ev.id and gr.student_id = ro.sid and gr.status = 'note'
    left join class_subjects cs on cs.class_id = ro.cid and cs.subject_id = ev.subject_id
  ), cur as (           -- moyenne de la période en cours, calculée comme sur le bulletin
    select x.sid, round(sum(x.a * x.k) / sum(x.k), 2) as avg, max(x.lastp) as p
    from (select sid, sub, k, lastp, count(*) as n, round(sum(v * w) / sum(w), 2) as a from g where p = lastp group by 1, 2, 3, 4) x
    group by 1 having sum(x.n) >= 3
  ), trend as (         -- 45 derniers jours comparés à avant, sur les mêmes matières
    select x.sid, x.cid, round(sum(x.a1 * x.k) / sum(x.k), 2) as now_avg, round(sum(x.a0 * x.k) / sum(x.k), 2) as old_avg
    from (select sid, cid, sub, k, count(*) filter (where recent) as n1, count(*) filter (where not recent) as n0,
                 sum(v * w) filter (where recent) / nullif(sum(w) filter (where recent), 0) as a1,
                 sum(v * w) filter (where not recent) / nullif(sum(w) filter (where not recent), 0) as a0
          from g group by 1, 2, 3, 4) x
    where x.n1 > 0 and x.n0 > 0
    group by 1, 2 having count(*) >= 2 and sum(x.n1) >= 3 and sum(x.n0) >= 3
  ), ctrend as (
    select cid, round(avg(now_avg), 2) as now_avg, round(avg(old_avg), 2) as old_avg from trend group by 1
  ), res as (
    select ro.*, coalesce(a.d, 0) as d, coalesce(a.nj, 0) as nj, coalesce(a.before, 0) as bef, coalesce(a.l, 0) as l,
           c.avg, c.p, t.now_avg, t.old_avg, ct.now_avg as cnow, ct.old_avg as cold
    from roster ro left join att a on a.sid = ro.sid left join cur c on c.sid = ro.sid
    left join trend t on t.sid = ro.sid left join ctrend ct on ct.cid = ro.cid
    where p_student is null or ro.sid = p_student
  ), flagged as (
    select res.*, array_remove(array[
      case when d >= coalesce(r.absence_days, 3) then 'absences' end,
      -- Une épreuve difficile fait baisser toute la classe : l'élève doit aussi baisser nettement plus qu'elle
      case when old_avg - now_avg >= coalesce(r.drop_points, 3)
            and (old_avg - now_avg) - (cold - cnow) >= coalesce(r.drop_points, 3) / 2 then 'baisse' end,
      case when avg < coalesce(r.low_average, 8) then 'moyenne' end,
      case when l >= coalesce(r.lates, 4) then 'retards' end], null) as why
    from res
  )
  select sid, fn, ln, mat, cid, cname, d::int, nj::int, bef::int, l::int, avg, p::int, now_avg, old_avg, cnow, cold, why
  from flagged where p_student is not null or cardinality(why) > 0
  order by cardinality(why) desc, cname, ln, fn;
end $$;

-- ---------------------------------------------------------------------
-- 2. DOCUMENTS EN UN CLIC
-- Chaque document porte un numéro et reste au registre ; « data » est une copie figée au moment de l'édition.
-- ---------------------------------------------------------------------
alter table public.schools add column signatory_name text check (length(signatory_name) <= 100),
  add column signatory_title text check (length(signatory_title) <= 100);

create table public.document_counters (
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null, year int not null, last_no int not null,
  primary key (school_id, kind, year)
);
create table public.issued_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  batch_id uuid not null,             -- documents édités ensemble : un seul PDF
  student_id uuid references public.students(id) on delete cascade,
  kind text not null check (kind in ('certificat','attestation','carte')),
  number text not null,
  data jsonb not null,
  issued_at timestamptz not null default now(),
  issued_by uuid references auth.users(id) on delete set null,
  issued_name text,
  unique (school_id, number)
);
create index on public.issued_documents(batch_id);
create index on public.issued_documents(student_id);
create index on public.issued_documents(school_id, issued_at desc);

alter table public.document_counters enable row level security;  -- aucune règle : fonction uniquement
alter table public.issued_documents enable row level security;
create policy issued_documents_read on public.issued_documents for select to authenticated using (public.is_school_admin(school_id));

create function public.issue_documents(p_school uuid, p_kind text, p_students uuid[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare x record; sc schools; v_batch uuid := gen_random_uuid(); v_no int; v_year int := extract(year from now() at time zone 'Africa/Dakar'); n int := 0;
  v_name text := (select nullif(full_name, '') from profiles where id = auth.uid());
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if p_kind is null or p_kind not in ('certificat','attestation','carte') then raise exception 'Document inconnu'; end if;
  if coalesce(cardinality(p_students), 0) not between 1 and 200 then raise exception 'Choisissez de 1 à 200 élèves'; end if;
  select * into sc from schools where id = p_school;
  for x in
    select s.*, c.name as class_name, y.label as year_label, y.ends_on, e.enrolled_on
    from students s join enrollments e on e.student_id = s.id and e.status = 'actif'
    join academic_years y on y.id = e.academic_year_id and y.is_current join classes c on c.id = e.class_id
    where s.school_id = p_school and s.status = 'actif' and s.id = any(p_students) order by s.last_name, s.first_name, s.id
  loop
    insert into document_counters as dc (school_id, kind, year, last_no) values (p_school, p_kind, v_year, 1)
    on conflict (school_id, kind, year) do update set last_no = dc.last_no + 1 returning last_no into v_no;
    insert into issued_documents (school_id, batch_id, student_id, kind, number, issued_by, issued_name, data)
    values (p_school, v_batch, x.id, p_kind,
      case p_kind when 'certificat' then 'CS' when 'attestation' then 'AI' else 'CE' end || '-' || v_year || '-' || lpad(v_no::text, 5, '0'),
      auth.uid(), v_name,
      jsonb_build_object('first_name', x.first_name, 'last_name', x.last_name, 'gender', x.gender, 'birth_date', x.birth_date, 'birth_place', x.birth_place,
        'matricule', x.matricule, 'class', x.class_name, 'year', x.year_label, 'year_end', x.ends_on, 'enrolled_on', x.enrolled_on,
        'signatory_name', sc.signatory_name, 'signatory_title', sc.signatory_title));
    n := n + 1;
  end loop;
  if n < (select count(distinct u) from unnest(p_students) u) then
    raise exception 'Un élève n''est pas inscrit dans une classe cette année : affectez-le d''abord à sa classe'; end if;
  return v_batch;
end $$;

-- ---------------------------------------------------------------------
-- 3. HEURES DES VACATAIRES
-- Prévu : l'emploi du temps, moins les jours sans cours. Fait : l'appel du jour le constate, sinon l'administration.
-- ---------------------------------------------------------------------
-- Table à part : les fiches « teachers » sont lisibles par les collègues et les familles, pas le taux horaire.
create table public.teacher_contracts (
  teacher_id uuid primary key references public.teachers(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  kind text not null default 'permanent' check (kind in ('permanent','vacataire')),
  hourly_rate_xof integer check (hourly_rate_xof between 1 and 1000000)
);
create index on public.teacher_contracts(school_id);

create table public.school_closures (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  label text not null check (length(trim(label)) between 2 and 100),
  starts_on date not null,
  ends_on date not null,
  check (ends_on >= starts_on and ends_on - starts_on <= 120)
);
create index on public.school_closures(school_id, starts_on);

create table public.teaching_records (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  day date not null,
  starts time not null,
  ends time not null check (ends > starts),
  planned boolean not null,           -- figurait à l'emploi du temps
  status text not null check (status in ('fait','non_fait','a_confirmer')),
  source text not null check (source in ('appel','administration')),
  note text check (length(note) <= 300),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_at timestamptz not null default now(),
  unique (teacher_id, class_id, day, starts)
);
create index on public.teaching_records(school_id, day);

-- État mensuel : « data » est figé à la validation, comme un bulletin
create table public.teacher_statements (
  teacher_id uuid not null references public.teachers(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  school_id uuid not null references public.schools(id) on delete cascade,
  data jsonb not null,
  validated_at timestamptz,           -- null : rouvert
  validated_by uuid references auth.users(id) on delete set null,
  validated_name text,
  primary key (teacher_id, month)
);
create index on public.teacher_statements(school_id, month);

create function public.check_contract() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select school_id from teachers where id = new.teacher_id) is distinct from new.school_id then
    raise exception 'Enseignant d''un autre établissement'; end if;
  return new;
end $$;
create trigger check_contract before insert or update on public.teacher_contracts for each row execute function public.check_contract();
create trigger audit after insert or update on public.teaching_records for each row execute function public.audit_trigger();

alter table public.teacher_contracts enable row level security;
alter table public.school_closures enable row level security;
alter table public.teaching_records enable row level security;
alter table public.teacher_statements enable row level security;
create policy contracts_admin on public.teacher_contracts for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy closures_admin on public.school_closures for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy teaching_records_read on public.teaching_records for select to authenticated
  using (public.is_school_admin(school_id) or teacher_id in (select public.my_teacher_ids()));
create policy statements_read on public.teacher_statements for select to authenticated using (public.is_school_admin(school_id));

-- Cours d'un enseignant sur un mois. Interne : aucun contrôle de droit ici.
create function public.teacher_lines(p_teacher uuid, p_month date)
returns table (day date, starts time, ends time, class_id uuid, class_name text, subject_id uuid, subject text, planned boolean, status text, source text, note text, recorded_at timestamptz)
language sql stable security definer set search_path = public as $$
  with slots as (
    select d::date as day, ts.starts, max(ts.ends) as ends, ts.class_id, (array_agg(ts.subject_id order by ts.id))[1] as subject_id, ts.school_id
    from generate_series(date_trunc('month', p_month)::date, (date_trunc('month', p_month) + interval '1 month - 1 day')::date, interval '1 day') d
    join timetable_slots ts on ts.teacher_id = p_teacher and ts.weekday = extract(isodow from d)
    join classes c on c.id = ts.class_id and not c.archived
    join academic_years y on y.id = c.academic_year_id and d::date between y.starts_on and y.ends_on
    group by d, ts.starts, ts.class_id, ts.school_id
  ), recs as (
    select * from teaching_records where teacher_id = p_teacher
      and day >= date_trunc('month', p_month)::date and day < (date_trunc('month', p_month) + interval '1 month')::date
  )
  select coalesce(r.day, s.day), coalesce(r.starts, s.starts), coalesce(r.ends, s.ends), c.id, c.name, su.id, su.name,
    coalesce(r.planned, true),
    case when r.id is not null then case r.status when 'a_confirmer' then 'a_verifier' else r.status end
         when exists (select 1 from school_closures k where k.school_id = s.school_id and s.day between k.starts_on and k.ends_on) then 'sans_cours'
         when s.day + s.ends > now() at time zone 'Africa/Dakar' then 'a_venir' else 'a_verifier' end,
    r.source, r.note, r.recorded_at
  from slots s full join recs r on r.day = s.day and r.starts = s.starts and r.class_id = s.class_id
  join classes c on c.id = coalesce(r.class_id, s.class_id) left join subjects su on su.id = coalesce(r.subject_id, s.subject_id)
$$;

-- Totaux : deux cours au même moment (classes regroupées) ne comptent qu'une fois
create function public.teacher_totals(p_teacher uuid, p_month date) returns jsonb
language sql stable security definer set search_path = public as $$
  with l as (select *, tsrange(day + starts, day + ends) as span from public.teacher_lines(p_teacher, p_month)),
  h as (
    select k, coalesce((select round(sum(extract(epoch from upper(m) - lower(m))) / 3600, 2) from unnest(u) m), 0) as hours
    from (select 'planned' as k, range_agg(span) as u from l where planned and status <> 'sans_cours'
          union all select 'done', range_agg(span) from l where status = 'fait'
          union all select 'missed', range_agg(span) filter (where status = 'non_fait')
            - coalesce(range_agg(span) filter (where status = 'fait'), '{}'::tsmultirange) from l) q
  )
  select jsonb_build_object(
    'planned', (select hours from h where k = 'planned'), 'done', (select hours from h where k = 'done'), 'missed', (select hours from h where k = 'missed'),
    'to_check', (select count(*) from l where status = 'a_verifier'), 'to_come', (select count(*) from l where status = 'a_venir'),
    'overlap', (select coalesce(sum(extract(epoch from ends - starts)) / 3600, 0) from l where status = 'fait') > (select hours from h where k = 'done') + 0.01,
    'rate', tc.hourly_rate_xof, 'amount', round((select hours from h where k = 'done') * tc.hourly_rate_xof))
  from (select 1) one left join teacher_contracts tc on tc.teacher_id = p_teacher
$$;

-- Vue d'ensemble du mois. Un état validé montre ses chiffres figés.
create function public.vacataire_hours(p_school uuid, p_month date)
returns table (teacher_id uuid, first_name text, last_name text, matricule text, phone text, totals jsonb, validated_at timestamptz, validated_name text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  return query
  select t.id, t.first_name, t.last_name, t.matricule, t.phone,
    case when st.validated_at is not null then st.data->'totals' else public.teacher_totals(t.id, p_month) end, st.validated_at, st.validated_name
  from teachers t left join teacher_contracts tc on tc.teacher_id = t.id
  left join teacher_statements st on st.teacher_id = t.id and st.month = date_trunc('month', p_month)::date
  where t.school_id = p_school and ((tc.kind = 'vacataire' and t.status = 'actif') or st.validated_at is not null
    or (tc.kind = 'vacataire' and exists (select 1 from teaching_records r where r.teacher_id = t.id and date_trunc('month', r.day) = date_trunc('month', p_month))))
  order by t.last_name, t.first_name;
end $$;

-- État d'un enseignant : lignes et totaux, figés s'il est validé
create function public.teacher_statement(p_teacher uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st teacher_statements;
begin
  if not public.is_school_admin((select school_id from teachers where id = p_teacher)) then raise exception 'Action non autorisée'; end if;
  select * into st from teacher_statements where teacher_id = p_teacher and month = date_trunc('month', p_month)::date;
  if st.validated_at is not null then
    return st.data || jsonb_build_object('validated_at', st.validated_at, 'validated_name', st.validated_name); end if;
  return jsonb_build_object('totals', public.teacher_totals(p_teacher, p_month),
    'lines', (select coalesce(jsonb_agg(to_jsonb(l) order by l.day, l.starts, l.class_name), '[]'::jsonb) from public.teacher_lines(p_teacher, p_month) l));
end $$;

create function public.month_closed(p_teacher uuid, p_day date) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from teacher_statements where teacher_id = p_teacher and month = date_trunc('month', p_day)::date and validated_at is not null)
$$;

-- L'appel constate le cours. Automatique seulement pour un cours de l'emploi du temps, le jour même et une fois commencé ;
-- sinon l'administration confirme. Renvoie : fait, a_confirmer, mois_valide ou null (rien à constater).
create function public.record_roll_call(p_class uuid, p_day date, p_starts time, p_ends time) returns text
language plpgsql security definer set search_path = public as $$
declare v_t teachers; s record; v_now timestamp := now() at time zone 'Africa/Dakar'; v_status text; v_out text;
begin
  select t.* into v_t from teachers t join classes c on c.id = p_class and c.school_id = t.school_id
  where t.id in (select public.my_teacher_ids()) and p_class in (select public.my_teaching_class_ids()) limit 1;
  if v_t.id is null then raise exception 'Action non autorisée'; end if;
  if p_ends <= p_starts then raise exception 'Horaire invalide'; end if;
  if p_day is null or p_day > v_now::date or p_day < v_now::date - 60 then return null; end if;
  if public.month_closed(v_t.id, p_day) then return 'mois_valide'; end if;
  for s in
    select ts.starts, max(ts.ends) as ends, (array_agg(ts.subject_id order by ts.id))[1] as subject_id, true as planned
    from timetable_slots ts join classes c on c.id = ts.class_id join academic_years y on y.id = c.academic_year_id and p_day between y.starts_on and y.ends_on
    where ts.teacher_id = v_t.id and ts.class_id = p_class and ts.weekday = extract(isodow from p_day)
      and ts.starts < p_ends and ts.ends > p_starts group by ts.starts
    union all
    select p_starts, p_ends, (select cs.subject_id from class_subjects cs where cs.class_id = p_class and cs.teacher_id = v_t.id order by cs.id limit 1), false
    where not exists (select 1 from timetable_slots ts where ts.teacher_id = v_t.id and ts.class_id = p_class
      and ts.weekday = extract(isodow from p_day) and ts.starts < p_ends and ts.ends > p_starts)
  loop
    v_status := case when s.planned and p_day = v_now::date and v_now >= p_day + s.starts - interval '15 minutes' then 'fait' else 'a_confirmer' end;
    insert into teaching_records as r (school_id, teacher_id, class_id, subject_id, day, starts, ends, planned, status, source, recorded_by)
    values (v_t.school_id, v_t.id, p_class, s.subject_id, p_day, s.starts, s.ends, s.planned, v_status, 'appel', auth.uid())
    on conflict (teacher_id, class_id, day, starts) do update set status = excluded.status, recorded_at = now()
      where r.source = 'appel' and r.status = 'a_confirmer' and excluded.status = 'fait';
    v_out := case when v_out = 'a_confirmer' then v_out else v_status end;
  end loop;
  return v_out;
end $$;

-- L'administration constate un cours (fait ou non), ou ajoute une heure hors emploi du temps
create function public.set_teaching_record(p_teacher uuid, p_class uuid, p_day date, p_starts time, p_ends time, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from teachers where id = p_teacher); sl record; v_note text := nullif(trim(p_note), '');
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  if (select school_id from classes where id = p_class) is distinct from v_school then raise exception 'Classe d''un autre établissement'; end if;
  if p_status is null or p_status not in ('fait','non_fait') then raise exception 'Statut inconnu'; end if;
  if p_day is null or p_starts is null or p_ends is null or p_ends <= p_starts then raise exception 'Date et horaires obligatoires : la fin doit suivre le début'; end if;
  if p_day > (now() at time zone 'Africa/Dakar')::date then raise exception 'Ce cours n''a pas encore eu lieu'; end if;
  if public.month_closed(p_teacher, p_day) then raise exception 'État du mois déjà validé : rouvrez-le pour le modifier'; end if;
  select ts.ends, ts.subject_id into sl from timetable_slots ts where ts.teacher_id = p_teacher and ts.class_id = p_class
    and ts.weekday = extract(isodow from p_day) and ts.starts = p_starts order by ts.id limit 1;
  if sl is null and v_note is null and not exists (select 1 from teaching_records where teacher_id = p_teacher and class_id = p_class and day = p_day and starts = p_starts) then
    raise exception 'Indiquez le motif de cette heure hors emploi du temps (rattrapage, remplacement…)'; end if;
  insert into teaching_records as r (school_id, teacher_id, class_id, subject_id, day, starts, ends, planned, status, source, note, recorded_by)
  values (v_school, p_teacher, p_class, coalesce(sl.subject_id, (select cs.subject_id from class_subjects cs where cs.class_id = p_class and cs.teacher_id = p_teacher order by cs.id limit 1)),
    p_day, p_starts, p_ends, sl is not null, p_status, 'administration', v_note, auth.uid())
  on conflict (teacher_id, class_id, day, starts) do update set status = excluded.status, ends = excluded.ends, source = 'administration',
    note = coalesce(excluded.note, r.note), recorded_by = auth.uid(), recorded_at = now();
end $$;

-- Tous les cours à vérifier du mois sont constatés faits, en une fois
create function public.confirm_month(p_teacher uuid, p_month date) returns integer
language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from teachers where id = p_teacher); n integer;
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  if public.month_closed(p_teacher, p_month) then raise exception 'État du mois déjà validé : rouvrez-le pour le modifier'; end if;
  insert into teaching_records (school_id, teacher_id, class_id, subject_id, day, starts, ends, planned, status, source, recorded_by)
  select v_school, p_teacher, l.class_id, l.subject_id, l.day, l.starts, l.ends, l.planned, 'fait', 'administration', auth.uid()
  from public.teacher_lines(p_teacher, p_month) l where l.status = 'a_verifier'
  on conflict (teacher_id, class_id, day, starts) do update set status = 'fait', source = 'administration', recorded_by = auth.uid(), recorded_at = now();
  get diagnostics n = row_count;
  return n;
end $$;

create function public.validate_statement(p_teacher uuid, p_month date) returns void
language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from teachers where id = p_teacher); d jsonb; m date := date_trunc('month', p_month)::date;
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  if public.month_closed(p_teacher, m) then raise exception 'Cet état est déjà validé'; end if;
  d := public.teacher_statement(p_teacher, m);
  if (d->'totals'->>'to_come')::int > 0 then raise exception 'Il reste des cours à venir ce mois-ci : validez l''état une fois le dernier cours passé'; end if;
  if (d->'totals'->>'to_check')::int > 0 then raise exception 'Il reste % cours à vérifier avant de valider', d->'totals'->>'to_check'; end if;
  if jsonb_array_length(d->'lines') = 0 then raise exception 'Aucun cours ce mois-ci'; end if;
  insert into teacher_statements (teacher_id, month, school_id, data, validated_at, validated_by, validated_name)
  values (p_teacher, m, v_school, d, now(), auth.uid(), (select nullif(full_name, '') from profiles where id = auth.uid()))
  on conflict (teacher_id, month) do update set data = excluded.data, validated_at = excluded.validated_at, validated_by = excluded.validated_by, validated_name = excluded.validated_name;
  insert into audit_logs (school_id, actor_id, action, entity, entity_id, details)
  values (v_school, auth.uid(), 'INSERT', 'teacher_statements', p_teacher, jsonb_build_object('apres', jsonb_build_object('label', to_char(m, 'MM/YYYY') || ' · ' || (select first_name || ' ' || upper(last_name) from teachers where id = p_teacher))));
end $$;

create function public.reopen_statement(p_teacher uuid, p_month date) returns void
language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from teachers where id = p_teacher); m date := date_trunc('month', p_month)::date;
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  update teacher_statements set validated_at = null where teacher_id = p_teacher and month = m and validated_at is not null;
  if not found then raise exception 'Cet état n''est pas validé'; end if;
  insert into audit_logs (school_id, actor_id, action, entity, entity_id, details)
  values (v_school, auth.uid(), 'UPDATE', 'teacher_statements', p_teacher, jsonb_build_object('apres', jsonb_build_object('label', to_char(m, 'MM/YYYY') || ' rouvert · ' || (select first_name || ' ' || upper(last_name) from teachers where id = p_teacher))));
end $$;

-- ---------------------------------------------------------------------
-- 4. Démonstration : données fictives, remises à zéro chaque nuit avec le reste
-- ---------------------------------------------------------------------
create function public.demo_administration(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid; x record; k int := 0; today date := (now() at time zone 'Africa/Dakar')::date;
begin
  if not exists (select 1 from schools where id = p_school and code like 'DEMO%') or exists (select 1 from teacher_contracts where school_id = p_school) then return; end if;
  select user_id into u from memberships where school_id = p_school and role = 'admin' order by staff_title limit 1;
  update schools set signatory_name = 'Mme Fatou Sall', signatory_title = 'Proviseur' where id = p_school and code = 'DEMO-LYC';
  insert into teacher_contracts (teacher_id, school_id, kind, hourly_rate_xof)
  select id, p_school, 'vacataire', 4000 + 500 * (row_number() over (order by matricule))::int from teachers
  where school_id = p_school and specialty in ('Espagnol','EPS','Philosophie','Mathématiques (Seconde)');
  -- Emplois du temps fictifs tirés au sort : un vacataire n'y garde qu'un cours à la fois
  update timetable_slots a set teacher_id = null where a.school_id = p_school and a.teacher_id in (select teacher_id from teacher_contracts where school_id = p_school)
    and exists (select 1 from timetable_slots b where b.teacher_id = a.teacher_id and b.weekday = a.weekday and b.starts < a.ends and b.ends > a.starts and b.id < a.id);
  -- Mois en cours et mois précédent : l'appel a constaté les cours, sauf quelques-uns ; les deux derniers jours restent à vérifier
  insert into teaching_records (school_id, teacher_id, class_id, subject_id, day, starts, ends, planned, status, source, note, recorded_by, recorded_at)
  select p_school, q.teacher_id, q.class_id, q.subject_id, q.day, q.starts, q.ends, true,
    case when q.rn % 11 = 0 then 'non_fait' else 'fait' end, case when q.rn % 11 = 0 then 'administration' else 'appel' end,
    case when q.rn % 11 = 0 then 'Absence signalée par l''enseignant' end, u, q.day + q.starts + interval '5 minutes'
  from (select t.teacher_id, l.*, row_number() over (partition by t.teacher_id order by l.day, l.starts) as rn
        from teacher_contracts t cross join generate_series(0, 1) m
        cross join lateral public.teacher_lines(t.teacher_id, (date_trunc('month', today) - make_interval(months => m))::date) l
        where t.school_id = p_school and l.status = 'a_verifier' and l.day < today - 2) q;

  -- Trois situations à suivre, dans trois classes
  for x in select distinct on (c.name) e.student_id, e.class_id, c.name from enrollments e join classes c on c.id = e.class_id join students s on s.id = e.student_id
           where e.school_id = p_school and e.status = 'actif' and s.last_name <> 'Diop' and c.name in ('1ère L2','1ère S1','2nde L') order by c.name, e.student_id loop
    k := k + 1;
    if k = 1 then       -- absences répétées
      insert into attendance (school_id, student_id, class_id, kind, day, starts, ends, justified, recorded_by)
      select p_school, x.student_id, x.class_id, 'absence', today - d, '08:00', '12:00', false, u from unnest(array[2, 6, 9, 13, 20]) d on conflict do nothing;
      insert into student_followups (school_id, student_id, action, note, created_by, created_name)
      values (p_school, x.student_id, 'appel', 'Famille jointe par téléphone. Elle vient au bureau vendredi.', u, 'Secrétariat');
    elsif k = 2 then    -- notes en baisse
      update grades g set value = case when ev.eval_date > today - 45 then greatest(2, g.value - 7) else least(20, g.value + 2) end
      from evaluations ev where ev.id = g.evaluation_id and g.student_id = x.student_id and g.status = 'note';
    else                -- retards
      insert into attendance (school_id, student_id, class_id, kind, day, starts, minutes, justified, recorded_by)
      select p_school, x.student_id, x.class_id, 'retard', today - d, '08:00', 5 + d % 15, false, u from unnest(array[1, 3, 7, 8, 14, 16]) d on conflict do nothing;
    end if;
  end loop;
end $$;

alter function public.demo_modules(uuid) rename to demo_modules_vie_ecole;
create function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.demo_modules_vie_ecole(p_school);
  perform public.demo_administration(p_school);
end $$;
select public.demo_administration(id) from public.schools where code = 'DEMO-LYC';

-- ---------------------------------------------------------------------
-- 5. Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.check_followup(), public.check_contract(), public.teacher_lines(uuid, date), public.teacher_totals(uuid, date),
  public.month_closed(uuid, date), public.demo_administration(uuid), public.demo_modules(uuid), public.demo_modules_vie_ecole(uuid) from public, anon, authenticated;
grant execute on function public.demo_modules(uuid), public.demo_administration(uuid) to service_role;
do $$
declare f text;
begin
  foreach f in array array['student_alerts(uuid, uuid)','issue_documents(uuid, text, uuid[])','vacataire_hours(uuid, date)','teacher_statement(uuid, date)',
    'record_roll_call(uuid, date, time, time)','set_teaching_record(uuid, uuid, date, time, time, text, text)','confirm_month(uuid, date)',
    'validate_statement(uuid, date)','reopen_statement(uuid, date)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
