-- =====================================================================
-- Qui peut écrire à qui
--   parent         : l'administration, et personne d'autre
--   élève/étudiant : l'administration et ses enseignants
--   enseignant     : l'administration, ses collègues et ses élèves, jamais les parents
--   administration : les parents, les élèves et les enseignants
-- Une conversation entre un enseignant et un élève est privée ; l'administration ne la lit que si l'un des deux
-- la signale, et jusqu'à ce que le signalement soit traité.
-- À appliquer AVANT le déploiement du code.
-- =====================================================================

-- La conversation relie celui qui écrit à l'école (family_user_id, family_name) à l'administration ou à un enseignant.
-- from_role dit qui il est. Avec « enseignant », il n'y a pas d'élève concerné.
alter table public.conversations add column from_role text;
alter table public.conversations alter column student_id drop not null;
update public.conversations c set from_role = case when s.user_id = c.family_user_id then 'eleve' else 'parent' end
  from public.students s where s.id = c.student_id;

-- Démonstration : la conversation parent-enseignant devient celle de l'élève. Ailleurs, il n'en existe aucune ;
-- s'il y en avait une, la contrainte plus bas arrêterait la migration sans rien changer.
update public.messages m set sender_id = s.user_id, sender_name = s.first_name || ' ' || upper(s.last_name)
  from public.conversations c join public.students s on s.id = c.student_id join public.schools sc on sc.id = c.school_id
  where m.conversation_id = c.id and m.sender_side = 'famille' and c.from_role = 'parent' and c.recipient = 'enseignant'
    and s.user_id is not null and sc.code = 'DEMO-LYC';
update public.conversations c set from_role = 'eleve', family_user_id = s.user_id, family_name = s.first_name || ' ' || upper(s.last_name)
  from public.students s, public.schools sc
  where s.id = c.student_id and sc.id = c.school_id and c.from_role = 'parent' and c.recipient = 'enseignant'
    and s.user_id is not null and sc.code = 'DEMO-LYC';

-- Une écriture interne qui ne précise pas from_role (relance des documents) : l'élève lui-même, sinon son parent
create function public.fill_conversation_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.from_role is null then
    new.from_role := case when exists (select 1 from students where id = new.student_id and user_id = new.family_user_id) then 'eleve' else 'parent' end;
  end if;
  return new;
end $$;
create trigger fill_conversation_role before insert on public.conversations for each row execute function public.fill_conversation_role();

alter table public.conversations alter column from_role set not null;
alter table public.conversations add constraint conversations_from_role_check check (from_role in ('parent','eleve','enseignant'));
alter table public.conversations add constraint conversations_pas_parent_enseignant check (not (from_role = 'parent' and recipient = 'enseignant'));
alter table public.conversations add constraint conversations_eleve_concerne check ((from_role = 'enseignant') = (student_id is null));

-- ---------------------------------------------------------------------
-- Signalements
-- ---------------------------------------------------------------------
create table public.conversation_reports (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  reported_by uuid references auth.users(id) on delete set null,
  reporter_role text not null check (reporter_role in ('eleve','enseignant')),
  reason text check (length(reason) <= 500),
  created_at timestamptz not null default now(),
  handled_at timestamptz,
  handled_by uuid references auth.users(id) on delete set null
);
create unique index on public.conversation_reports(conversation_id, reporter_role) where handled_at is null;
create index on public.conversation_reports(reported_by);
create index on public.conversation_reports(handled_by);
alter table public.conversation_reports enable row level security;
-- L'autre personne ne sait pas qu'il y a eu un signalement
create policy reports_read on public.conversation_reports for select to authenticated using (
  reported_by = (select auth.uid())
  or exists (select 1 from public.conversations c where c.id = conversation_id and public.is_school_admin(c.school_id)));

-- Ne répond qu'à l'administration : un enseignant ne peut pas savoir ainsi que son élève a signalé
create function public.conversation_reported(p_conv uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversation_reports r join conversations c on c.id = r.conversation_id
    where r.conversation_id = p_conv and r.handled_at is null and public.is_school_admin(c.school_id))
$$;

-- ---------------------------------------------------------------------
-- Qui lit une conversation
-- p_side : 'famille' (parent), 'eleve', 'enseignant', 'administration', ou 'signalement' (administration, lecture seule)
-- ---------------------------------------------------------------------
create or replace function public.in_conversation(p_conv uuid, p_side text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations c where c.id = p_conv and case p_side
    when 'famille' then c.from_role = 'parent' and c.family_user_id = auth.uid() and public.has_role(c.school_id, array['parent']::public.app_role[])
    when 'eleve' then c.from_role = 'eleve' and c.family_user_id = auth.uid() and public.has_role(c.school_id, array['student']::public.app_role[])
    when 'enseignant' then c.teacher_id in (select public.my_teacher_ids())
      or (c.from_role = 'enseignant' and c.family_user_id = auth.uid() and public.has_role(c.school_id, array['teacher']::public.app_role[]))
    when 'administration' then c.recipient = 'administration' and public.is_school_admin(c.school_id)
    when 'signalement' then c.recipient = 'enseignant' and c.from_role = 'eleve' and public.is_school_admin(c.school_id) and public.conversation_reported(c.id)
    else false end)
$$;

alter policy conversations_read on public.conversations using (
  (family_user_id = (select auth.uid()) and public.has_role(school_id,
    array[case from_role when 'parent' then 'parent' when 'eleve' then 'student' else 'teacher' end]::public.app_role[]))
  or (recipient = 'administration' and public.is_school_admin(school_id))
  or (recipient = 'enseignant' and teacher_id in (select public.my_teacher_ids()))
  or (recipient = 'enseignant' and from_role = 'eleve' and public.is_school_admin(school_id) and public.conversation_reported(id)));

-- ---------------------------------------------------------------------
-- Destinataires possibles : la même liste sert à l'écran et au contrôle de l'envoi
-- Sans élève : l'administration et les enseignants. Avec un élève : cet élève et, pour l'administration, ses parents.
-- ---------------------------------------------------------------------
create function public.message_recipients(p_school uuid, p_side text, p_student uuid default null)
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
  select 'parent:' || p.id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name), coalesce(sp.relationship, 'parent')
  from target s cross join sc join student_parents sp on sp.student_id = s.id join parents p on p.id = sp.parent_id
  join memberships m on m.user_id = p.user_id and m.school_id = s.school_id and m.role = 'parent' and m.active
  where exists (select 1 from adm) and not sc.adult
$$;

-- Les comptes des parents ne concernent plus que l'administration
create or replace function public.student_family_accounts(p_student uuid)
returns table (user_id uuid, name text, relationship text)
language sql stable security definer set search_path = public as $$
  with ok as (select s.id, s.school_id, s.user_id, s.first_name, s.last_name, sc.school_type from students s join schools sc on sc.id = s.school_id
    where s.id = p_student and public.is_school_admin(s.school_id))
  select p.user_id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name), sp.relationship
  from ok join student_parents sp on sp.student_id = ok.id join parents p on p.id = sp.parent_id
  join memberships m on m.user_id = p.user_id and m.school_id = ok.school_id and m.role = 'parent' and m.active
  union all
  select ok.user_id, ok.first_name || ' ' || upper(ok.last_name), 'étudiant' from ok
  join memberships m on m.user_id = ok.user_id and m.school_id = ok.school_id and m.role = 'student' and m.active
  where ok.school_type in ('superieur','formation_pro')
$$;

-- ---------------------------------------------------------------------
-- Écrire
-- ---------------------------------------------------------------------
create or replace function public.send_message(p_conv uuid, p_side text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare c conversations; v_name text; v_first boolean;
begin
  if p_side = 'signalement' or not public.in_conversation(p_conv, p_side) then raise exception 'Conversation introuvable'; end if;
  select * into c from conversations where id = p_conv;
  if p_side = 'famille' and c.student_id not in (select public.my_responsible_student_ids()) then
    raise exception 'Vous n''êtes plus rattaché à cet élève'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Écrivez votre message'; end if;
  if length(p_body) > 4000 then raise exception 'Message trop long (4 000 caractères maximum)'; end if;
  if (select count(*) from messages where sender_id = auth.uid() and created_at > now() - interval '10 minutes') >= 30 then
    raise exception 'Trop de messages envoyés : réessayez dans quelques minutes'; end if;
  -- 'famille' = celui qui écrit à l'école (parent, élève, ou enseignant à l'administration ou à un collègue), 'ecole' = l'autre
  v_first := p_side in ('famille','eleve') or (p_side = 'enseignant' and c.from_role = 'enseignant' and c.family_user_id = auth.uid());
  v_name := case when v_first then c.family_name
    when p_side = 'enseignant' then (select first_name || ' ' || upper(last_name) from teachers where id = c.teacher_id)
    else (select coalesce(nullif(p.full_name, ''), 'Administration') || coalesce(' (' || m.staff_title || ')', '')
          from profiles p left join memberships m on m.user_id = p.id and m.school_id = c.school_id and m.role = 'admin' where p.id = auth.uid()) end;
  insert into messages (conversation_id, sender_id, sender_side, sender_name, body)
  values (p_conv, auth.uid(), case when v_first then 'famille' else 'ecole' end, v_name, trim(p_body));
  update conversations set last_message_at = now() where id = p_conv;
  insert into conversation_reads values (p_conv, auth.uid(), now()) on conflict (conversation_id, user_id) do update set read_at = now();
end $$;

-- p_to : une valeur de message_recipients. p_student : l'élève concerné, pour un parent, ou l'élève choisi.
create function public.open_conversation(p_school uuid, p_side text, p_to text, p_subject text, p_body text, p_student uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_kind text := split_part(p_to, ':', 1); v_ref uuid := nullif(split_part(p_to, ':', 2), '')::uuid; v_id uuid;
  v_user uuid; v_name text; v_role text; v_student uuid; v_teacher uuid;
begin
  if p_side = 'administration' and not coalesce(public.is_school_admin(p_school), false) then raise exception 'Action non autorisée'; end if;
  if not exists (select 1 from public.message_recipients(p_school, p_side, p_student) r where r.value = p_to) then
    raise exception 'Vous ne pouvez pas écrire à cette personne'; end if;
  if length(trim(coalesce(p_subject, ''))) < 2 then raise exception 'Indiquez l''objet du message'; end if;
  if p_side = 'famille' or v_kind = 'parent' then
    v_role := 'parent'; v_student := p_student;
    select p.user_id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name)
      into v_user, v_name from parents p join student_parents sp on sp.parent_id = p.id and sp.student_id = p_student
      where p.school_id = p_school and case when v_kind = 'parent' then p.id = v_ref else p.user_id = auth.uid() end limit 1;
  elsif p_side = 'eleve' or v_kind = 'eleve' then
    v_role := 'eleve';
    select s.id, s.user_id, s.first_name || ' ' || upper(s.last_name) into v_student, v_user, v_name from students s
      where s.school_id = p_school and case when v_kind = 'eleve' then s.id = v_ref else s.id in (select public.my_student_ids()) end limit 1;
  else  -- entre l'administration et un enseignant, ou entre deux enseignants
    v_role := 'enseignant';
    select t.user_id, t.first_name || ' ' || upper(t.last_name) into v_user, v_name from teachers t
      where t.school_id = p_school and case when p_side = 'administration' then t.id = v_ref else t.id in (select public.my_teacher_ids()) end limit 1;
  end if;
  if p_side = 'enseignant' and v_kind = 'eleve' then
    select t.id into v_teacher from teachers t where t.school_id = p_school and t.id in (select public.my_teacher_ids()) limit 1;
  elsif p_side in ('eleve','enseignant') and v_kind = 'enseignant' then v_teacher := v_ref; end if;
  insert into conversations (school_id, student_id, family_user_id, family_name, from_role, recipient, teacher_id, subject)
  values (p_school, v_student, v_user, v_name, v_role, case when v_teacher is null then 'administration' else 'enseignant' end, v_teacher, trim(p_subject))
  returning id into v_id;
  perform public.send_message(v_id, p_side, p_body);
  return v_id;
end $$;

-- L'ancienne fonction laissait un parent écrire à un enseignant : elle est fermée, open_conversation la remplace
create or replace function public.start_conversation(p_side text, p_student uuid, p_subject text, p_body text,
  p_teacher uuid default null, p_family uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
begin raise exception 'Action non autorisée'; end $$;
revoke all on function public.start_conversation(text, uuid, text, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.mark_conversation_read(p_conv uuid, p_side text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_side = 'signalement' or not public.in_conversation(p_conv, p_side) then return; end if;
  insert into conversation_reads values (p_conv, auth.uid(), now()) on conflict (conversation_id, user_id) do update set read_at = now();
end $$;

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
      else c.family_name || case c.from_role when 'parent' then ' (parent)' when 'enseignant' then ' (enseignant)'
        else case when sc.school_type in ('superieur','formation_pro') then ' (étudiant)' else ' (élève)' end end end,
    c.last_message_at, (select left(m.body, 120) from messages m where m.conversation_id = c.id order by m.created_at desc limit 1),
    (select count(*) from messages m where m.conversation_id = c.id and m.sender_side = case when c.first then 'ecole' else 'famille' end
      and m.created_at > coalesce((select r.read_at from conversation_reads r where r.conversation_id = c.id and r.user_id = auth.uid()), '-infinity'))
  from mine c join schools sc on sc.id = c.school_id left join students s on s.id = c.student_id
  order by c.last_message_at desc limit 200
$$;

-- ---------------------------------------------------------------------
-- Signaler, puis traiter
-- ---------------------------------------------------------------------
create function public.report_conversation(p_conv uuid, p_side text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_side is null or p_side not in ('eleve','enseignant') or not public.in_conversation(p_conv, p_side)
    or not exists (select 1 from conversations where id = p_conv and from_role = 'eleve' and recipient = 'enseignant') then
    raise exception 'Conversation introuvable'; end if;
  if length(p_reason) > 500 then raise exception 'Motif trop long (500 caractères maximum)'; end if;
  insert into conversation_reports (conversation_id, reported_by, reporter_role, reason) values (p_conv, auth.uid(), p_side, nullif(trim(p_reason), ''))
  on conflict (conversation_id, reporter_role) where handled_at is null do nothing;
end $$;

create function public.close_conversation_report(p_conv uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.in_conversation(p_conv, 'signalement') then raise exception 'Conversation introuvable'; end if;
  update conversation_reports set handled_at = now(), handled_by = auth.uid() where conversation_id = p_conv and handled_at is null;
end $$;

create function public.reported_conversations(p_school uuid)
returns table (id uuid, subject text, student_name text, teacher_name text, reporter_role text, reason text, reported_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.subject, c.family_name, coalesce((select t.first_name || ' ' || upper(t.last_name) from teachers t where t.id = c.teacher_id), 'Enseignant'),
    r.reporter_role, r.reason, r.created_at
  from conversation_reports r join conversations c on c.id = r.conversation_id
  where c.school_id = p_school and r.handled_at is null and public.is_school_admin(p_school)
  order by r.created_at desc
$$;

-- ---------------------------------------------------------------------
-- Démonstration : mêmes données qu'avant (bulletins, frais, messages), l'élève remplace le parent face à l'enseignant
-- ---------------------------------------------------------------------
create or replace function public.demo_modules_base(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare yr academic_years; u_admin uuid; par parents; awa uuid; cls uuid; t teachers; kid students; cv uuid; x record; i int; v_year_start date;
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

  -- Une conversation du parent avec l'administration, une de l'élève avec son enseignant
  insert into conversations (school_id, student_id, family_user_id, family_name, from_role, recipient, subject, last_message_at)
  values (p_school, awa, par.user_id, par.first_name || ' ' || upper(par.last_name), 'parent', 'administration', 'Certificat de scolarité', now() - interval '3 hours') returning id into cv;
  insert into messages (conversation_id, sender_id, sender_side, sender_name, body, created_at) values
    (cv, par.user_id, 'famille', par.first_name || ' ' || upper(par.last_name), 'Bonjour, je souhaite obtenir un certificat de scolarité pour ma fille. Quand puis-je passer le retirer ?', now() - interval '1 day'),
    (cv, u_admin, 'ecole', 'Secrétariat', 'Bonjour, le certificat est prêt. Vous pouvez le retirer au secrétariat du lundi au vendredi, de 8 h à 13 h.', now() - interval '3 hours');
  select tt.* into t from teachers tt join class_subjects cs on cs.teacher_id = tt.id where cs.class_id = cls and tt.user_id is not null limit 1;
  select s.* into kid from students s where s.id = awa and s.user_id is not null;
  if t.id is not null and kid.id is not null then
    insert into conversations (school_id, student_id, family_user_id, family_name, from_role, recipient, teacher_id, subject, last_message_at)
    values (p_school, awa, kid.user_id, kid.first_name || ' ' || upper(kid.last_name), 'eleve', 'enseignant', t.id, 'Préparation du prochain devoir', now() - interval '5 hours') returning id into cv;
    insert into messages (conversation_id, sender_id, sender_side, sender_name, body, created_at) values
      (cv, kid.user_id, 'famille', kid.first_name || ' ' || upper(kid.last_name), 'Bonjour, quels chapitres faut-il réviser en priorité pour le prochain devoir ?', now() - interval '5 hours');
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.fill_conversation_role(), public.demo_modules_base(uuid) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['conversation_reported(uuid)','message_recipients(uuid, text, uuid)','open_conversation(uuid, text, text, text, text, uuid)',
    'report_conversation(uuid, text, text)','close_conversation_report(uuid)','reported_conversations(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
