-- =====================================================================
-- Bulletins, frais de scolarité et messagerie école-familles.
-- Les écritures sensibles (publication, encaissement, messages) passent par des fonctions :
-- les tables n'ont alors aucune règle d'écriture, un appel direct à l'API est refusé.
-- =====================================================================

-- Élèves dont l'utilisateur est le responsable : ses enfants, ou lui-même dans le supérieur
-- (étudiant majeur). Un élève de collège ou de lycée ne voit ni les finances ni la messagerie.
create or replace function public.my_responsible_student_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select sp.student_id from public.student_parents sp
  join public.parents p on p.id = sp.parent_id
  where p.user_id = auth.uid() and public.has_role(p.school_id, array['parent']::public.app_role[])
  union
  select s.id from public.students s join public.schools sc on sc.id = s.school_id
  where s.user_id = auth.uid() and sc.school_type in ('superieur','formation_pro')
    and public.has_role(s.school_id, array['student']::public.app_role[])
$$;

-- =====================================================================
-- 1. BULLETINS
-- =====================================================================
create table public.bulletin_periods (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  period smallint not null check (period between 1 and 3),
  starts_on date,   -- dates servant à compter les absences et retards
  ends_on date,
  published_at timestamptz,
  published_by uuid references auth.users(id) on delete set null,
  unique (class_id, period),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index on public.bulletin_periods(school_id);

-- Appréciation de l'enseignant, par matière
create table public.bulletin_comments (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  period smallint not null check (period between 1 and 3),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  comment text not null check (length(trim(comment)) between 1 and 300),
  updated_at timestamptz not null default now(),
  primary key (class_id, student_id, period, subject_id)
);
create index on public.bulletin_comments(student_id);
create index on public.bulletin_comments(school_id);

-- Bulletin d'un élève. « data » est une copie figée au moment de la publication.
create table public.bulletins (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  period smallint not null check (period between 1 and 3),
  council_comment text check (length(council_comment) <= 500),
  mention text check (mention in ('Félicitations','Tableau d''honneur','Encouragements','Avertissement travail','Avertissement conduite','Blâme')),
  decision text check (length(decision) <= 150),
  data jsonb,
  published_at timestamptz,
  unique (class_id, student_id, period)
);
create index on public.bulletins(student_id);
create index on public.bulletins(school_id);

create or replace function public.check_bulletin_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.classes where id = new.class_id and school_id = new.school_id)
     or not exists (select 1 from public.enrollments where class_id = new.class_id and student_id = new.student_id)
     or not exists (select 1 from public.class_subjects where class_id = new.class_id and subject_id = new.subject_id) then
    raise exception 'Élève ou matière hors de cette classe'; end if;
  if exists (select 1 from public.bulletin_periods where class_id = new.class_id and period = new.period and published_at is not null) then
    raise exception 'Les bulletins de cette période sont déjà publiés'; end if;
  new.updated_at := now();
  return new;
end $$;
create trigger check_bulletin_comment before insert or update on public.bulletin_comments
  for each row execute function public.check_bulletin_comment();
create trigger audit after insert or update or delete on public.bulletin_periods
  for each row execute function public.audit_trigger();

alter table public.bulletin_periods enable row level security;
alter table public.bulletin_comments enable row level security;
alter table public.bulletins enable row level security;

create policy bulletin_periods_read on public.bulletin_periods for select to authenticated using (
  public.is_school_admin(school_id) or class_id in (select public.my_teaching_class_ids()));
create policy bulletin_comments_read on public.bulletin_comments for select to authenticated using (
  public.is_school_admin(school_id) or class_id in (select public.my_teaching_class_ids()));
create policy bulletin_comments_write on public.bulletin_comments for all to authenticated
  using ((class_id, subject_id) in (select * from public.my_teaching_pairs())
         and not exists (select 1 from public.bulletin_periods p where p.class_id = bulletin_comments.class_id
                         and p.period = bulletin_comments.period and p.published_at is not null))
  with check ((class_id, subject_id) in (select * from public.my_teaching_pairs()));
create policy bulletins_read on public.bulletins for select to authenticated using (
  public.is_school_admin(school_id) or class_id in (select public.my_teaching_class_ids())
  or (published_at is not null and student_id in (select public.my_family_student_ids())));

-- Calcul des bulletins d'une classe. Interne : aucun contrôle de droit ici.
-- Moyennes sur 20 ; absent, dispensé et non rendu ne comptent pas ; ex æquo = même rang.
create or replace function public.bulletin_data(p_class uuid, p_period int)
returns table (student_id uuid, data jsonb)
language sql stable security definer set search_path = public as $$
  with cl as (
    select c.id, c.school_id, c.name, y.label as year_label, y.starts_on as year_start, s.period_type, s.use_ranking,
           case s.period_type when 'trimestre' then 3 else 2 end as last_period
    from classes c join academic_years y on y.id = c.academic_year_id join schools s on s.id = c.school_id where c.id = p_class
  ), roster as (
    select e.student_id from enrollments e where e.class_id = p_class and e.status = 'actif'
  ), subj as (          -- moyenne par élève, période et matière
    select g.student_id, ev.period, ev.subject_id,
           round(sum(g.value * 20 / ev.out_of * ev.coefficient) / sum(ev.coefficient), 2) as avg
    from evaluations ev join grades g on g.evaluation_id = ev.id join roster r on r.student_id = g.student_id
    where ev.class_id = p_class and ev.published and g.status = 'note' and ev.period <= p_period
    group by 1, 2, 3
  ), coef as (
    select cs.subject_id, cs.coefficient, t.first_name, t.last_name from class_subjects cs
    left join teachers t on t.id = cs.teacher_id where cs.class_id = p_class
  ), gen as (           -- moyenne générale par élève et période
    select sb.student_id, sb.period, round(sum(sb.avg * coalesce(c.coefficient, 1)) / sum(coalesce(c.coefficient, 1)), 2) as avg,
           sum(coalesce(c.coefficient, 1)) as coefs
    from subj sb left join coef c using (subject_id) group by 1, 2
  ), ranked as (
    select g.*, rank() over (order by g.avg desc) as rk from gen g where g.period = p_period
  ), cstat as (
    select round(avg(avg), 2) as a, min(avg) as mn, max(avg) as mx, count(*) as n from ranked
  ), sstat as (
    select subject_id, round(avg(avg), 2) as a, min(avg) as mn, max(avg) as mx from subj where period = p_period group by 1
  ), lines as (
    select sb.student_id, jsonb_agg(jsonb_build_object(
        'subject', su.name, 'coef', coalesce(c.coefficient, 1), 'avg', sb.avg, 'class_avg', ss.a, 'min', ss.mn, 'max', ss.mx,
        'teacher', case when c.last_name is not null then left(c.first_name, 1) || '. ' || upper(c.last_name) end,
        'comment', bc.comment) order by su.name) as j
    from subj sb join subjects su on su.id = sb.subject_id join sstat ss on ss.subject_id = sb.subject_id
    left join coef c on c.subject_id = sb.subject_id
    left join bulletin_comments bc on bc.class_id = p_class and bc.student_id = sb.student_id and bc.period = p_period and bc.subject_id = sb.subject_id
    where sb.period = p_period group by 1
  ), span as (
    select coalesce(bp.starts_on, cl.year_start) as d1, coalesce(bp.ends_on, current_date) as d2
    from cl left join bulletin_periods bp on bp.class_id = cl.id and bp.period = p_period
  ), att as (
    select a.student_id, count(*) filter (where a.kind = 'absence') as abs,
           count(*) filter (where a.kind = 'absence' and not a.justified) as abs_nj,
           count(*) filter (where a.kind = 'retard') as late
    from attendance a, span where a.student_id in (select r.student_id from roster r) and a.day between span.d1 and span.d2 group by 1
  )
  select r.student_id, jsonb_build_object(
    'class', cl.name, 'year', cl.year_label, 'period', p_period, 'period_type', cl.period_type,
    'subjects', coalesce(l.j, '[]'::jsonb), 'general', k.avg, 'coefs', k.coefs,
    'rank', case when cl.use_ranking then k.rk end, 'ranked', cs.n, 'class_size', (select count(*) from roster),
    'class_avg', cs.a, 'class_min', cs.mn, 'class_max', cs.mx,
    'absences', coalesce(a.abs, 0), 'unjustified', coalesce(a.abs_nj, 0), 'lates', coalesce(a.late, 0),
    'annual', case when p_period = cl.last_period then (select round(avg(g.avg), 2) from gen g where g.student_id = r.student_id) end)
  from roster r cross join cl cross join cstat cs
  left join ranked k on k.student_id = r.student_id
  left join lines l on l.student_id = r.student_id
  left join att a on a.student_id = r.student_id
$$;

-- Aperçu avant publication : direction et enseignants de la classe
create or replace function public.preview_bulletins(p_class uuid, p_period int)
returns table (student_id uuid, data jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.is_school_admin((select c.school_id from classes c where c.id = p_class))
          or p_class in (select public.my_teaching_class_ids())) then raise exception 'Action non autorisée'; end if;
  return query select b.student_id, b.data from public.bulletin_data(p_class, p_period) b;
end $$;

-- Conseil de classe : appréciation générale, mention, décision ; dates de la période
create or replace function public.save_bulletin_council(p_class uuid, p_period int, p_from date, p_to date, p_rows jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from classes where id = p_class);
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  insert into bulletin_periods as bp (school_id, class_id, period, starts_on, ends_on) values (v_school, p_class, p_period, p_from, p_to)
  on conflict (class_id, period) do update set starts_on = excluded.starts_on, ends_on = excluded.ends_on
  where bp.published_at is null;
  if not found then raise exception 'Bulletins déjà publiés : rouvrez la période pour les modifier'; end if;
  insert into bulletins (school_id, class_id, student_id, period, council_comment, mention, decision)
  select v_school, p_class, x.student_id, p_period, nullif(trim(x.comment), ''), nullif(x.mention, ''), nullif(trim(x.decision), '')
  from jsonb_to_recordset(p_rows) as x(student_id uuid, comment text, mention text, decision text)
  join enrollments e on e.student_id = x.student_id and e.class_id = p_class
  on conflict (class_id, student_id, period) do update
    set council_comment = excluded.council_comment, mention = excluded.mention, decision = excluded.decision;
end $$;

create or replace function public.publish_bulletins(p_class uuid, p_period int) returns integer
language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from classes where id = p_class); n integer;
begin
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  -- Verrou de la période : une seule publication à la fois
  insert into bulletin_periods as bp (school_id, class_id, period, published_at, published_by) values (v_school, p_class, p_period, now(), auth.uid())
  on conflict (class_id, period) do update set published_at = now(), published_by = auth.uid() where bp.published_at is null;
  if not found then raise exception 'Ces bulletins sont déjà publiés'; end if;
  insert into bulletins (school_id, class_id, student_id, period, data, published_at)
  select v_school, p_class, d.student_id, p_period, d.data, now() from public.bulletin_data(p_class, p_period) d
  where d.data->>'general' is not null
  on conflict (class_id, student_id, period) do update set data = excluded.data, published_at = excluded.published_at;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Aucune note publiée pour cette période'; end if;
  return n;
end $$;

create or replace function public.reopen_bulletins(p_class uuid, p_period int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_school_admin((select school_id from classes where id = p_class)) then raise exception 'Action non autorisée'; end if;
  update bulletin_periods set published_at = null, published_by = null where class_id = p_class and period = p_period;
  update bulletins set published_at = null where class_id = p_class and period = p_period;
end $$;

-- =====================================================================
-- 2. FRAIS DE SCOLARITÉ
-- =====================================================================
-- Un frais s'applique à toute l'école, à un niveau ou à une classe, pour une année.
create table public.fee_items (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  level_id uuid references public.levels(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  label text not null check (length(trim(label)) between 2 and 100),
  amount_xof integer not null check (amount_xof between 1 and 50000000),
  due_on date not null,
  created_at timestamptz not null default now(),
  check (level_id is null or class_id is null)
);
create index on public.fee_items(school_id, academic_year_id);
create index on public.fee_items(class_id);
create index on public.fee_items(level_id);

-- Bourse, remise (montant négatif) ou supplément (positif) propre à un élève
create table public.fee_adjustments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  label text not null check (length(trim(label)) between 2 and 100),
  amount_xof integer not null check (amount_xof <> 0 and abs(amount_xof) <= 50000000),
  created_at timestamptz not null default now()
);
create index on public.fee_adjustments(student_id);
create index on public.fee_adjustments(school_id);

-- Encaissements : jamais modifiés ni supprimés, seulement annulés avec un motif.
-- Pas de cascade depuis l'élève : un dossier avec des paiements s'archive, il ne se supprime pas.
create table public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id),
  academic_year_id uuid not null references public.academic_years(id),
  receipt_no text not null,
  amount_xof integer not null check (amount_xof between 1 and 50000000),
  method text not null check (method in ('especes','cheque','virement','wave','orange_money','autre')),
  reference text check (length(reference) <= 80),
  paid_on date not null,
  note text check (length(note) <= 200),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_name text,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  cancel_reason text check (length(cancel_reason) <= 200),
  unique (school_id, receipt_no)
);
create index on public.fee_payments(student_id);
create index on public.fee_payments(school_id, paid_on desc);
create index on public.fee_payments(academic_year_id);

create table public.receipt_counters (
  school_id uuid primary key references public.schools(id) on delete cascade,
  last_no integer not null default 0
);
alter table public.receipt_counters enable row level security;  -- aucune règle : interne
revoke all on public.receipt_counters from anon, authenticated;

create or replace function public.check_fees() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from academic_years where id = new.academic_year_id and school_id = new.school_id) then
    raise exception 'Année scolaire d''un autre établissement'; end if;
  if tg_table_name = 'fee_items' then
    if new.level_id is not null and not exists (select 1 from levels where id = new.level_id and school_id = new.school_id) then
      raise exception 'Niveau d''un autre établissement'; end if;
    if new.class_id is not null and not exists (select 1 from classes where id = new.class_id and school_id = new.school_id and academic_year_id = new.academic_year_id) then
      raise exception 'Classe d''un autre établissement ou d''une autre année'; end if;
  elsif not exists (select 1 from students where id = new.student_id and school_id = new.school_id) then
    raise exception 'Élève d''un autre établissement';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['fee_items','fee_adjustments','fee_payments'] loop
    execute format('create trigger check_fees before insert or update on public.%I for each row execute function public.check_fees()', t);
    execute format('create trigger audit after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy fee_items_admin on public.fee_items for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy fee_items_family on public.fee_items for select to authenticated using (
  exists (select 1 from public.enrollments e join public.classes c on c.id = e.class_id
          where e.student_id in (select public.my_responsible_student_ids()) and e.status = 'actif'
            and e.school_id = fee_items.school_id and e.academic_year_id = fee_items.academic_year_id
            and (fee_items.class_id is null or fee_items.class_id = c.id) and (fee_items.level_id is null or fee_items.level_id = c.level_id)));
create policy fee_adjustments_admin on public.fee_adjustments for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy fee_adjustments_family on public.fee_adjustments for select to authenticated
  using (student_id in (select public.my_responsible_student_ids()));
create policy fee_payments_read on public.fee_payments for select to authenticated
  using (public.is_school_admin(school_id) or student_id in (select public.my_responsible_student_ids()));

create or replace function public.next_receipt(p_school uuid) returns text
language sql volatile security definer set search_path = public as $$
  insert into receipt_counters as r (school_id, last_no) values (p_school, 1)
  on conflict (school_id) do update set last_no = r.last_no + 1
  returning 'R' || to_char(now(), 'YYYY') || '-' || lpad(r.last_no::text, 5, '0')
$$;

create or replace function public.record_fee_payment(p_student uuid, p_amount int, p_method text, p_paid_on date,
  p_reference text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_school uuid; v_year uuid; v_id uuid;
begin
  select school_id into v_school from students where id = p_student;
  if v_school is null or not public.is_school_admin(v_school) then raise exception 'Action non autorisée'; end if;
  select id into v_year from academic_years where school_id = v_school and is_current;
  if v_year is null then raise exception 'Aucune année scolaire en cours'; end if;
  if p_amount is null or p_amount < 1 then raise exception 'Montant invalide'; end if;
  if p_paid_on is null or p_paid_on > current_date then raise exception 'La date du paiement ne peut pas être dans le futur'; end if;
  insert into fee_payments (school_id, student_id, academic_year_id, receipt_no, amount_xof, method, reference, paid_on, note, recorded_by, recorded_name)
  values (v_school, p_student, v_year, public.next_receipt(v_school), p_amount, p_method, nullif(trim(p_reference), ''), p_paid_on,
    nullif(trim(p_note), ''), auth.uid(), (select full_name from profiles where id = auth.uid()))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.cancel_fee_payment(p_id uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not coalesce(public.is_school_admin((select school_id from fee_payments where id = p_id)), false) then raise exception 'Action non autorisée'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Indiquez le motif de l''annulation'; end if;
  update fee_payments set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason) where id = p_id and cancelled_at is null;
  if not found then raise exception 'Ce paiement est déjà annulé'; end if;
end $$;

-- Soldes de l'année en cours : toute l'école pour la direction, ses enfants pour un responsable
create or replace function public.student_balances(p_school uuid)
returns table (student_id uuid, class_id uuid, class_name text, total bigint, due_now bigint, paid bigint)
language sql stable security definer set search_path = public as $$
  with allowed as (
    select e.student_id, e.class_id, c.name, c.level_id, e.academic_year_id from enrollments e
    join academic_years y on y.id = e.academic_year_id and y.is_current
    join classes c on c.id = e.class_id
    where e.school_id = p_school and e.status = 'actif'
      and ((select public.is_school_admin(p_school)) or e.student_id in (select public.my_responsible_student_ids()))
  )
  select a.student_id, a.class_id, a.name,
    coalesce(f.total, 0) + coalesce(j.total, 0), coalesce(f.due, 0) + coalesce(j.total, 0), coalesce(p.total, 0)
  from allowed a
  left join lateral (select sum(i.amount_xof) as total, sum(i.amount_xof) filter (where i.due_on < current_date) as due from fee_items i
    where i.school_id = p_school and i.academic_year_id = a.academic_year_id
      and (i.class_id is null or i.class_id = a.class_id) and (i.level_id is null or i.level_id = a.level_id)) f on true
  left join lateral (select sum(x.amount_xof) as total from fee_adjustments x where x.student_id = a.student_id and x.academic_year_id = a.academic_year_id) j on true
  left join lateral (select sum(x.amount_xof) as total from fee_payments x where x.student_id = a.student_id and x.academic_year_id = a.academic_year_id and x.cancelled_at is null) p on true
$$;

-- =====================================================================
-- 3. MESSAGERIE
-- Une conversation concerne un élève, entre UN responsable et l'administration OU un enseignant.
-- Personne d'autre n'y a accès : ni l'autre parent, ni un autre enseignant, ni ÉcoleConnect.
-- =====================================================================
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  family_user_id uuid not null references auth.users(id) on delete cascade,
  family_name text not null,
  recipient text not null check (recipient in ('administration','enseignant')),
  teacher_id uuid references public.teachers(id) on delete set null,
  subject text not null check (length(trim(subject)) between 2 and 120),
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (recipient = 'enseignant' or teacher_id is null)
);
create index on public.conversations(school_id, last_message_at desc);
create index on public.conversations(family_user_id);
create index on public.conversations(teacher_id);
create index on public.conversations(student_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_side text not null check (sender_side in ('famille','ecole')),
  sender_name text not null,
  body text not null check (length(trim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index on public.messages(conversation_id, created_at);
create index on public.messages(sender_id, created_at);

create table public.conversation_reads (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index on public.conversation_reads(user_id);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.conversation_reads enable row level security;

-- p_side : 'famille', 'administration' ou 'enseignant' (une même personne peut avoir plusieurs rôles)
create or replace function public.in_conversation(p_conv uuid, p_side text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations c where c.id = p_conv and case p_side
    when 'famille' then c.family_user_id = auth.uid() and public.has_role(c.school_id, array['parent','student']::public.app_role[])
    when 'administration' then c.recipient = 'administration' and public.is_school_admin(c.school_id)
    when 'enseignant' then c.recipient = 'enseignant' and c.teacher_id in (select public.my_teacher_ids())
    else false end)
$$;

create policy conversations_read on public.conversations for select to authenticated using (
  (family_user_id = auth.uid() and public.has_role(school_id, array['parent','student']::public.app_role[]))
  or (recipient = 'administration' and public.is_school_admin(school_id))
  or (recipient = 'enseignant' and teacher_id in (select public.my_teacher_ids())));
create policy messages_read on public.messages for select to authenticated using (
  conversation_id in (select id from public.conversations));
create policy reads_self on public.conversation_reads for select to authenticated using (user_id = auth.uid());

-- Responsables joignables d'un élève (avec un compte actif)
create or replace function public.student_family_accounts(p_student uuid)
returns table (user_id uuid, name text, relationship text)
language sql stable security definer set search_path = public as $$
  with ok as (select s.id, s.school_id, s.user_id, s.first_name, s.last_name, sc.school_type from students s join schools sc on sc.id = s.school_id
    where s.id = p_student and (public.is_school_admin(s.school_id) or s.id in (select public.my_taught_student_ids())))
  select p.user_id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name), sp.relationship
  from ok join student_parents sp on sp.student_id = ok.id join parents p on p.id = sp.parent_id
  join memberships m on m.user_id = p.user_id and m.school_id = ok.school_id and m.role = 'parent' and m.active
  union all
  select ok.user_id, ok.first_name || ' ' || upper(ok.last_name), 'étudiant' from ok
  join memberships m on m.user_id = ok.user_id and m.school_id = ok.school_id and m.role = 'student' and m.active
  where ok.school_type in ('superieur','formation_pro')
$$;

create or replace function public.send_message(p_conv uuid, p_side text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare c conversations; v_name text;
begin
  if not public.in_conversation(p_conv, p_side) then raise exception 'Conversation introuvable'; end if;
  select * into c from conversations where id = p_conv;
  if p_side = 'famille' and c.student_id not in (select public.my_responsible_student_ids()) then
    raise exception 'Vous n''êtes plus rattaché à cet élève'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Écrivez votre message'; end if;
  if length(p_body) > 4000 then raise exception 'Message trop long (4 000 caractères maximum)'; end if;
  if (select count(*) from messages where sender_id = auth.uid() and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Trop de messages envoyés : réessayez dans quelques minutes'; end if;
  v_name := case p_side when 'famille' then c.family_name
    when 'enseignant' then (select first_name || ' ' || upper(last_name) from teachers where id = c.teacher_id)
    else (select coalesce(nullif(p.full_name, ''), 'Administration') || coalesce(' (' || m.staff_title || ')', '')
          from profiles p left join memberships m on m.user_id = p.id and m.school_id = c.school_id and m.role = 'admin' where p.id = auth.uid()) end;
  insert into messages (conversation_id, sender_id, sender_side, sender_name, body)
  values (p_conv, auth.uid(), case p_side when 'famille' then 'famille' else 'ecole' end, v_name, trim(p_body));
  update conversations set last_message_at = now() where id = p_conv;
  insert into conversation_reads values (p_conv, auth.uid(), now()) on conflict (conversation_id, user_id) do update set read_at = now();
end $$;

-- p_teacher : enseignant contacté par la famille (null = administration)
-- p_family : responsable contacté par l'école
create or replace function public.start_conversation(p_side text, p_student uuid, p_subject text, p_body text,
  p_teacher uuid default null, p_family uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_school uuid := (select school_id from students where id = p_student); v_family uuid; v_teacher uuid; v_name text; v_id uuid;
begin
  if p_side = 'famille' then
    if p_student not in (select public.my_responsible_student_ids()) then raise exception 'Élève introuvable'; end if;
    v_family := auth.uid();
    select coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name) into v_name
      from parents p where p.user_id = v_family and p.school_id = v_school;
    if v_name is null then select first_name || ' ' || upper(last_name) into v_name from students where id = p_student; end if;
    if p_teacher is not null then
      select t.id into v_teacher from teachers t join class_subjects cs on cs.teacher_id = t.id
        join enrollments e on e.class_id = cs.class_id and e.student_id = p_student and e.status = 'actif'
        where t.id = p_teacher and t.status = 'actif' limit 1;
      if v_teacher is null then raise exception 'Cet enseignant n''a pas cet élève'; end if;
    end if;
  elsif p_side in ('administration','enseignant') then
    if p_side = 'administration' and not coalesce(public.is_school_admin(v_school), false) then raise exception 'Action non autorisée'; end if;
    if p_side = 'enseignant' then
      if p_student not in (select public.my_taught_student_ids()) then raise exception 'Cet élève n''est pas dans vos classes'; end if;
      select id into v_teacher from teachers where school_id = v_school and id in (select public.my_teacher_ids()) limit 1;
      if v_teacher is null then raise exception 'Action non autorisée'; end if;
    end if;
    select f.user_id, f.name into v_family, v_name from public.student_family_accounts(p_student) f where f.user_id = p_family limit 1;
    if v_family is null then raise exception 'Ce responsable n''a pas de compte actif'; end if;
  else raise exception 'Action non autorisée'; end if;
  if length(trim(coalesce(p_subject, ''))) < 2 then raise exception 'Indiquez l''objet du message'; end if;
  insert into conversations (school_id, student_id, family_user_id, family_name, recipient, teacher_id, subject)
  values (v_school, p_student, v_family, v_name, case when v_teacher is null then 'administration' else 'enseignant' end, v_teacher, trim(p_subject))
  returning id into v_id;
  perform public.send_message(v_id, p_side, p_body);
  return v_id;
end $$;

create or replace function public.mark_conversation_read(p_conv uuid, p_side text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.in_conversation(p_conv, p_side) then return; end if;
  insert into conversation_reads values (p_conv, auth.uid(), now()) on conflict (conversation_id, user_id) do update set read_at = now();
end $$;

-- Liste des conversations d'un espace, avec le dernier message et le nombre de messages non lus
create or replace function public.my_conversations(p_school uuid, p_side text)
returns table (id uuid, subject text, student_name text, other_name text, last_message_at timestamptz, excerpt text, unread bigint)
language sql stable security definer set search_path = public as $$
  select c.id, c.subject, s.first_name || ' ' || upper(s.last_name),
    case when p_side <> 'famille' then c.family_name when c.recipient = 'administration' then 'Administration'
         else coalesce((select t.first_name || ' ' || upper(t.last_name) from teachers t where t.id = c.teacher_id), 'Enseignant') end,
    c.last_message_at, (select left(m.body, 120) from messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*) from messages m where m.conversation_id = c.id and m.sender_side = case p_side when 'famille' then 'ecole' else 'famille' end
      and m.created_at > coalesce((select r.read_at from conversation_reads r where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity'))
  from conversations c join students s on s.id = c.student_id
  where c.school_id = p_school and case p_side
    when 'famille' then c.family_user_id = auth.uid() and public.has_role(p_school, array['parent','student']::public.app_role[])
    when 'administration' then c.recipient = 'administration' and public.is_school_admin(p_school)
    when 'enseignant' then c.recipient = 'enseignant' and c.teacher_id in (select public.my_teacher_ids()) else false end
  order by c.last_message_at desc limit 200
$$;

-- =====================================================================
-- 4. DÉMONSTRATION : données fictives des trois modules
-- =====================================================================
create or replace function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare yr academic_years; u_admin uuid; par parents; awa uuid; cls uuid; t teachers; cv uuid; x record; i int; v_year_start date;
begin
  if p_school is null or not exists (select 1 from schools where id = p_school and code like 'DEMO%') then return; end if;
  select * into yr from academic_years where school_id = p_school and is_current;
  select user_id into u_admin from memberships where school_id = p_school and role = 'admin' order by staff_title limit 1;
  v_year_start := yr.starts_on;

  -- Frais : inscription puis neuf mensualités
  insert into fee_items (school_id, academic_year_id, label, amount_xof, due_on) values (p_school, yr.id, 'Frais d''inscription', 50000, v_year_start);
  for i in 0..8 loop
    insert into fee_items (school_id, academic_year_id, label, amount_xof, due_on)
    values (p_school, yr.id, 'Mensualité ' || (i + 1) || ' sur 9', 35000, (date_trunc('month', v_year_start) + make_interval(months => i))::date + 9);
  end loop;
  for x in select e.student_id, (hashtext(e.student_id::text) & 3) as k from enrollments e where e.school_id = p_school and e.academic_year_id = yr.id order by e.student_id loop
    insert into fee_payments (school_id, student_id, academic_year_id, receipt_no, amount_xof, method, paid_on, recorded_by, recorded_name)
    values (p_school, x.student_id, yr.id, public.next_receipt(p_school), 85000, 'especes', least(v_year_start + 3, current_date), u_admin, 'Secrétariat');
    if x.k < 3 then
      insert into fee_payments (school_id, student_id, academic_year_id, receipt_no, amount_xof, method, paid_on, recorded_by, recorded_name)
      values (p_school, x.student_id, yr.id, public.next_receipt(p_school), 35000, (array['especes','wave','cheque'])[x.k + 1], least(v_year_start + 36, current_date), u_admin, 'Secrétariat');
    end if;
    if x.k < 2 then
      insert into fee_payments (school_id, student_id, academic_year_id, receipt_no, amount_xof, method, paid_on, recorded_by, recorded_name)
      values (p_school, x.student_id, yr.id, public.next_receipt(p_school), 35000, 'orange_money', least(v_year_start + 66, current_date), u_admin, 'Secrétariat');
    end if;
  end loop;

  select p.* into par from parents p join student_parents sp on sp.parent_id = p.id where p.school_id = p_school and p.user_id is not null limit 1;
  select e.student_id, e.class_id into awa, cls from student_parents sp join students s on s.id = sp.student_id
    join enrollments e on e.student_id = s.id and e.academic_year_id = yr.id where sp.parent_id = par.id order by s.user_id nulls last limit 1;
  if awa is null then return; end if;

  -- Bulletins du premier semestre publiés pour cette classe
  insert into bulletin_comments (class_id, student_id, period, subject_id, school_id, comment)
  select cls, d.student_id, 1, su.id, p_school,
    case when (l->>'avg')::numeric >= 14 then 'Très bon travail, continuez ainsi.' when (l->>'avg')::numeric >= 10 then 'Ensemble satisfaisant, peut encore progresser.'
         else 'Des difficultés : un travail plus régulier est nécessaire.' end
  from public.bulletin_data(cls, 1) d cross join jsonb_array_elements(d.data->'subjects') l join subjects su on su.school_id = p_school and su.name = l->>'subject'
  join class_subjects cs on cs.class_id = cls and cs.subject_id = su.id;
  insert into bulletins (school_id, class_id, student_id, period, council_comment, mention)
  select p_school, cls, d.student_id, 1,
    case when (d.data->>'general')::numeric >= 14 then 'Excellent semestre. Le conseil félicite l''élève pour son sérieux.' when (d.data->>'general')::numeric >= 10 then 'Semestre satisfaisant. Poursuivez vos efforts.' else 'Résultats insuffisants. Le conseil attend un réel sursaut.' end,
    case when (d.data->>'general')::numeric >= 14 then 'Félicitations' when (d.data->>'general')::numeric >= 12 then 'Encouragements' end
  from public.bulletin_data(cls, 1) d;
  update bulletins b set data = d.data, published_at = now() from public.bulletin_data(cls, 1) d
    where b.class_id = cls and b.period = 1 and b.student_id = d.student_id and d.data->>'general' is not null;
  insert into bulletin_periods (school_id, class_id, period, published_at, published_by) values (p_school, cls, 1, now(), u_admin);

  -- Deux conversations avec la famille
  insert into conversations (school_id, student_id, family_user_id, family_name, recipient, subject, last_message_at)
  values (p_school, awa, par.user_id, par.first_name || ' ' || upper(par.last_name), 'administration', 'Certificat de scolarité', now() - interval '3 hours') returning id into cv;
  insert into messages (conversation_id, sender_id, sender_side, sender_name, body, created_at) values
    (cv, par.user_id, 'famille', par.first_name || ' ' || upper(par.last_name), 'Bonjour, je souhaite obtenir un certificat de scolarité pour ma fille. Quand puis-je passer le retirer ?', now() - interval '1 day'),
    (cv, u_admin, 'ecole', 'Secrétariat', 'Bonjour, le certificat est prêt. Vous pouvez le retirer au secrétariat du lundi au vendredi, de 8 h à 13 h.', now() - interval '3 hours');
  select tt.* into t from teachers tt join class_subjects cs on cs.teacher_id = tt.id where cs.class_id = cls and tt.user_id is not null limit 1;
  if t.id is not null then
    insert into conversations (school_id, student_id, family_user_id, family_name, recipient, teacher_id, subject, last_message_at)
    values (p_school, awa, par.user_id, par.first_name || ' ' || upper(par.last_name), 'enseignant', t.id, 'Préparation du prochain devoir', now() - interval '5 hours') returning id into cv;
    insert into messages (conversation_id, sender_id, sender_side, sender_name, body, created_at) values
      (cv, par.user_id, 'famille', par.first_name || ' ' || upper(par.last_name), 'Bonjour, quels chapitres faut-il réviser en priorité pour le prochain devoir ?', now() - interval '5 hours');
  end if;
end $$;

-- La remise à zéro nocturne de la démo garde son nom : elle ajoute maintenant ces données
alter function public.reset_demo_school() rename to reset_demo_school_base;
create or replace function public.reset_demo_school() returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare s uuid := public.reset_demo_school_base();
begin
  perform public.demo_modules(s);
  delete from public.audit_logs where school_id = s;
  return s;
end $$;

-- =====================================================================
-- 5. Droits d'exécution
-- =====================================================================
revoke all on function public.check_bulletin_comment(), public.check_fees(), public.bulletin_data(uuid, int), public.next_receipt(uuid),
  public.demo_modules(uuid), public.reset_demo_school(), public.reset_demo_school_base() from public, anon, authenticated;
grant execute on function public.demo_modules(uuid) to service_role;
do $$
declare f text;
begin
  foreach f in array array['my_responsible_student_ids()','preview_bulletins(uuid, int)','save_bulletin_council(uuid, int, date, date, jsonb)',
    'publish_bulletins(uuid, int)','reopen_bulletins(uuid, int)','record_fee_payment(uuid, int, text, date, text, text)','cancel_fee_payment(uuid, text)',
    'student_balances(uuid)','in_conversation(uuid, text)','student_family_accounts(uuid)','send_message(uuid, text, text)',
    'start_conversation(text, uuid, text, text, uuid, uuid)','mark_conversation_read(uuid, text)','my_conversations(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
