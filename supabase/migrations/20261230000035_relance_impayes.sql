-- =====================================================================
-- Impayés : ce que chaque élève doit à ce jour, et la relance de sa famille.
-- Même règle de retard que student_balances : une échéance est en retard le lendemain de sa date,
-- et les paiements couvrent les échéances les plus anciennes d'abord.
-- Tests : web/scripts/test-impayes.mjs
-- =====================================================================

create table public.fee_reminders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  channel text not null check (channel in ('message','whatsapp')),
  amount_xof bigint not null check (amount_xof > 0),   -- montant en retard au moment de la relance
  deadline date,
  sent_at timestamptz not null default now(),
  sent_by uuid references auth.users(id) on delete set null,
  sent_name text
);
create index on public.fee_reminders(student_id, sent_at desc);
create index on public.fee_reminders(school_id);
create index on public.fee_reminders(sent_by);
alter table public.fee_reminders enable row level security;
-- Écriture par fonction seulement. La famille est prévenue par son message.
create policy fee_reminders_read on public.fee_reminders for select to authenticated using (public.can_manage_fees(school_id));

-- Une ligne par échéance en retard et non couverte. Interne : aucun contrôle de droit ici.
create function public.fee_late_lines(p_school uuid, p_student uuid default null)
returns table (student_id uuid, class_id uuid, label text, due_on date, left_xof bigint)
language sql stable security definer set search_path = public as $$
  with e as (
    select e.student_id as sid, e.class_id as cid, c.level_id as lid, e.academic_year_id as yid,
      coalesce((select sum(p.amount_xof) from fee_payments p where p.student_id = e.student_id and p.academic_year_id = e.academic_year_id and p.cancelled_at is null), 0)
      - coalesce((select sum(a.amount_xof) from fee_adjustments a where a.student_id = e.student_id and a.academic_year_id = e.academic_year_id), 0) as credit
    from enrollments e join academic_years y on y.id = e.academic_year_id and y.is_current join classes c on c.id = e.class_id
    where e.school_id = p_school and e.status = 'actif' and (p_student is null or e.student_id = p_student)
  ), i as (
    select e.sid, e.cid, e.credit, f.label, f.due_on, f.amount_xof as amount, sum(f.amount_xof) over (partition by e.sid order by f.due_on, f.label, f.id) as upto
    from e join fee_items f on f.school_id = p_school and f.academic_year_id = e.yid and f.due_on < current_date
      and (f.class_id is null or f.class_id = e.cid) and (f.level_id is null or f.level_id = e.lid)
  )
  select i.sid, i.cid, i.label, i.due_on, least(i.amount, i.upto - i.credit)::bigint from i where i.upto > i.credit
  union all
  -- Suppléments de l'élève qu'aucun paiement ne couvre
  select e.sid, e.cid, 'Supplément', null::date, (-e.credit)::bigint from e where e.credit < 0
$$;

-- Élèves en retard de paiement, avec le détail et qui prévenir
create function public.late_fee_overview(p_school uuid, p_student uuid default null)
returns table (student_id uuid, first_name text, last_name text, matricule text, class_id uuid, class_name text,
  late bigint, since date, lines jsonb, contacts jsonb, reminders int, last_reminder timestamptz, last_channel text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_adult boolean;
begin
  if not coalesce(public.can_manage_fees(p_school), false) then raise exception 'Action non autorisée'; end if;
  select school_type in ('superieur','formation_pro') into v_adult from schools where id = p_school;
  return query
  with l as (
    select x.student_id as sid, x.class_id as cid, sum(x.left_xof)::bigint as n, min(x.due_on) as d,
      jsonb_agg(jsonb_build_object('label', x.label, 'due_on', x.due_on, 'left', x.left_xof) order by x.due_on nulls last, x.label) as j
    from public.fee_late_lines(p_school, p_student) x group by 1, 2
  ), fam as (
    select sp.student_id as sid, jsonb_agg(jsonb_build_object('parent_id', p.id, 'name', p.first_name || ' ' || upper(p.last_name), 'phone', p.phone,
        'relationship', sp.relationship, 'account', m.user_id is not null) order by p.last_name, p.first_name, p.id) as j
    from student_parents sp join parents p on p.id = sp.parent_id
    left join memberships m on m.user_id = p.user_id and m.school_id = p_school and m.role = 'parent' and m.active
    where p.school_id = p_school and (p_student is null or sp.student_id = p_student) group by 1
  ), rem as (
    select r.student_id as sid, count(*)::int as n, max(r.sent_at) as at, (array_agg(r.channel order by r.sent_at desc))[1] as ch
    from fee_reminders r where r.school_id = p_school and (p_student is null or r.student_id = p_student) group by 1
  )
  select s.id, s.first_name, s.last_name, s.matricule, c.id, c.name, l.n, l.d, l.j,
    case when v_adult then jsonb_build_array(jsonb_build_object('parent_id', null, 'name', s.first_name || ' ' || upper(s.last_name), 'phone', s.phone, 'relationship', 'étudiant',
      'account', exists (select 1 from memberships m where m.user_id = s.user_id and m.school_id = p_school and m.role = 'student' and m.active)))
    else coalesce(fam.j, '[]') end,
    coalesce(rem.n, 0), rem.at, rem.ch
  from l join students s on s.id = l.sid join classes c on c.id = l.cid left join fam on fam.sid = l.sid left join rem on rem.sid = l.sid
  order by l.n desc, s.last_name, s.first_name, s.id;
end $$;

create function public.fcfa(n bigint) returns text language sql immutable set search_path = public as $$
  select replace(to_char(n, 'FM999,999,999,990'), ',', ' ') || ' FCFA'
$$;

-- Texte de la relance : le même dans la messagerie et sur WhatsApp. Null si tout est à jour. Interne.
create function public.fee_message(p_student uuid, p_deadline date) returns text
language sql stable security definer set search_path = public as $$
  select 'Bonjour,' || E'\n\n' || 'Sauf erreur de notre part, il reste ' || public.fcfa(sum(l.left_xof)::bigint) || ' à payer à ce jour pour '
    || case when sc.school_type in ('superieur','formation_pro') then 'votre scolarité' else 'la scolarité de ' || s.first_name || ' ' || upper(s.last_name) end
    || ' (' || c.name || ') :' || E'\n'
    || string_agg('- ' || l.label || coalesce(', échéance du ' || to_char(l.due_on, 'DD/MM/YYYY'), '') || ' : ' || public.fcfa(l.left_xof), E'\n' order by l.due_on nulls last, l.label) || E'\n\n'
    || 'Merci de régler ce montant auprès de l''administration' || coalesce(' avant le ' || to_char(p_deadline, 'DD/MM/YYYY'), ' dès que possible') || '. '
    || 'Si vous avez déjà payé, ou si vous avez besoin d''un délai, dites-le-nous.' || E'\n\n' || sc.name
  from students s join schools sc on sc.id = s.school_id join public.fee_late_lines(s.school_id, s.id) l on true join classes c on c.id = l.class_id
  where s.id = p_student group by s.id, sc.id, c.id
$$;

-- Comptes à prévenir : les parents/tuteurs, ou l'étudiant après le bac. Interne : aucun contrôle de droit ici.
create function public.fee_family_accounts(p_student uuid) returns table (user_id uuid, name text)
language sql stable security definer set search_path = public as $$
  select distinct on (p.user_id) p.user_id, coalesce(case p.civility when 'M' then 'M. ' when 'Mme' then 'Mme ' end, '') || p.first_name || ' ' || upper(p.last_name)
  from students s join schools sc on sc.id = s.school_id and sc.school_type not in ('superieur','formation_pro')
  join student_parents sp on sp.student_id = s.id join parents p on p.id = sp.parent_id
  join memberships m on m.user_id = p.user_id and m.school_id = s.school_id and m.role = 'parent' and m.active
  where s.id = p_student
  union all
  select s.user_id, s.first_name || ' ' || upper(s.last_name)
  from students s join schools sc on sc.id = s.school_id and sc.school_type in ('superieur','formation_pro')
  join memberships m on m.user_id = s.user_id and m.school_id = s.school_id and m.role = 'student' and m.active
  where s.id = p_student
$$;

-- Relance par la messagerie : un message par responsable qui a un compte, dans la même conversation d'une fois sur l'autre.
-- Jamais deux messages le même jour. En lot (p_min_days > 1), une relance WhatsApp récente compte aussi.
create function public.remind_late_fees(p_school uuid, p_students uuid[], p_deadline date default null, p_min_days int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid; f record; v_text text; v_conv uuid; v_n int; v_name text; v_days int := greatest(coalesce(p_min_days, 1), 1);
  today date := (now() at time zone 'Africa/Dakar')::date; sent int := 0; no_account int := 0; recent int := 0; up_to_date int := 0;
begin
  if not coalesce(public.can_manage_fees(p_school), false) then raise exception 'Action non autorisée'; end if;
  if coalesce(cardinality(p_students), 0) not between 1 and 500 then raise exception 'Choisissez de 1 à 500 élèves'; end if;
  if p_deadline < today then raise exception 'La date limite est déjà passée'; end if;
  if exists (select 1 from unnest(p_students) x where not exists (select 1 from students where id = x and school_id = p_school)) then
    raise exception 'Élève d''un autre établissement'; end if;
  perform pg_advisory_xact_lock(hashtext('impayes' || p_school::text));  -- deux clics en même temps : un seul envoi
  select coalesce(nullif(p.full_name, ''), 'Administration') || coalesce(' (' || m.staff_title || ')', '') into v_name
    from profiles p left join memberships m on m.user_id = p.id and m.school_id = p_school and m.role = 'admin' where p.id = auth.uid();
  for v in select distinct x from unnest(p_students) x loop
    v_text := public.fee_message(v, p_deadline);
    if v_text is null then up_to_date := up_to_date + 1; continue; end if;
    if exists (select 1 from fee_reminders where student_id = v and (channel = 'message' or v_days > 1)
      and (sent_at at time zone 'Africa/Dakar')::date > today - v_days) then recent := recent + 1; continue; end if;
    v_n := 0;
    for f in select a.user_id, a.name from public.fee_family_accounts(v) a loop
      select id into v_conv from conversations where student_id = v and family_user_id = f.user_id and recipient = 'administration'
        and subject = 'Frais de scolarité à régler' order by last_message_at desc limit 1;
      if v_conv is null then
        insert into conversations (school_id, student_id, family_user_id, family_name, recipient, subject)
        values (p_school, v, f.user_id, f.name, 'administration', 'Frais de scolarité à régler') returning id into v_conv;
      end if;
      insert into messages (conversation_id, sender_id, sender_side, sender_name, body) values (v_conv, auth.uid(), 'ecole', coalesce(v_name, 'Administration'), v_text);
      update conversations set last_message_at = now() where id = v_conv;
      v_n := v_n + 1;
    end loop;
    if v_n = 0 then no_account := no_account + 1; continue; end if;
    insert into fee_reminders (school_id, student_id, channel, amount_xof, deadline, sent_by, sent_name)
    select p_school, v, 'message', sum(l.left_xof), p_deadline, auth.uid(), v_name from public.fee_late_lines(p_school, v) l;
    sent := sent + 1;
  end loop;
  return jsonb_build_object('sent', sent, 'no_account', no_account, 'recent', recent, 'up_to_date', up_to_date);
end $$;

-- Relance par WhatsApp : le message est préparé et noté, la personne l'envoie elle-même.
-- p_parent null : l'étudiant lui-même (après le bac)
create function public.whatsapp_fee_reminder(p_student uuid, p_parent uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st students; v_phone text; v_text text;
begin
  select * into st from students where id = p_student;
  if st.id is null or not coalesce(public.can_manage_fees(st.school_id), false) then raise exception 'Action non autorisée'; end if;
  if p_parent is not null then
    select p.phone into v_phone from parents p join student_parents sp on sp.parent_id = p.id and sp.student_id = st.id where p.id = p_parent;
  elsif (select school_type in ('superieur','formation_pro') from schools where id = st.school_id) then v_phone := st.phone; end if;
  if nullif(trim(v_phone), '') is null then raise exception 'Aucun numéro de téléphone enregistré'; end if;
  v_text := public.fee_message(p_student, null);
  if v_text is null then raise exception 'Aucun paiement en retard'; end if;
  insert into fee_reminders (school_id, student_id, channel, amount_xof, sent_by, sent_name)
  select st.school_id, st.id, 'whatsapp', sum(l.left_xof), auth.uid(), (select nullif(full_name, '') from profiles where id = auth.uid())
  from public.fee_late_lines(st.school_id, st.id) l;
  return jsonb_build_object('phone', v_phone, 'text', v_text);
end $$;

-- ---------------------------------------------------------------------
-- Démonstration : quelques relances fictives, remises à zéro chaque nuit avec le reste
-- ---------------------------------------------------------------------
create function public.demo_fee_reminders(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  if not exists (select 1 from schools where id = p_school and code like 'DEMO%') or exists (select 1 from fee_reminders where school_id = p_school) then return; end if;
  select user_id into u from memberships where school_id = p_school and role = 'admin' order by staff_title limit 1;
  insert into fee_reminders (school_id, student_id, channel, amount_xof, sent_at, sent_by, sent_name)
  select p_school, l.student_id, 'whatsapp', sum(l.left_xof), now() - interval '9 days', u, 'Secrétariat'
  from public.fee_late_lines(p_school) l join students s on s.id = l.student_id where s.last_name <> 'Diop' and hashtext(s.matricule) & 3 = 0 group by l.student_id;
end $$;

alter function public.demo_modules(uuid) rename to demo_modules_evaluations;
create function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.demo_modules_evaluations(p_school);
  perform public.demo_fee_reminders(p_school);
end $$;
select public.demo_fee_reminders(id) from public.schools where code = 'DEMO-LYC';

-- ---------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.fee_late_lines(uuid, uuid), public.fee_message(uuid, date), public.fcfa(bigint), public.fee_family_accounts(uuid),
  public.demo_fee_reminders(uuid), public.demo_modules(uuid), public.demo_modules_evaluations(uuid) from public, anon, authenticated;
grant execute on function public.demo_modules(uuid), public.demo_fee_reminders(uuid) to service_role;
do $$
declare f text;
begin
  foreach f in array array['late_fee_overview(uuid, uuid)','remind_late_fees(uuid, uuid[], date, int)','whatsapp_fee_reminder(uuid, uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
