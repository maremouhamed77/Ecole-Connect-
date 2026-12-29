-- =====================================================================
-- Dossiers des élèves : pièces demandées par l'école, ce qui manque pour chacun, relance de la famille.
-- Aucune copie de pièce n'est stockée : l'école reçoit le papier et le note.
-- Tests : web/scripts/test-dossiers.mjs
-- =====================================================================

-- Pièces demandées. On ne supprime pas, on cesse de demander : ce qui a été pointé est gardé.
create table public.required_documents (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  label text not null check (length(trim(label)) between 2 and 80),
  detail text check (length(detail) <= 200),          -- « Original et deux photocopies »
  level_id uuid references public.levels(id) on delete cascade,  -- null : tous les niveaux
  new_only boolean not null default false,            -- pas demandée aux réinscrits
  yearly boolean not null default false,              -- à redonner chaque année (photos, assurance…)
  active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create unique index on public.required_documents(school_id, lower(trim(label)), coalesce(level_id, '00000000-0000-0000-0000-000000000000'));
create index on public.required_documents(level_id);

-- Pointage. Aucune ligne = pièce manquante.
create table public.student_documents (
  student_id uuid not null references public.students(id) on delete cascade,
  document_id uuid not null references public.required_documents(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  status text not null check (status in ('recu','dispense')),
  academic_year_id uuid not null references public.academic_years(id) on delete cascade,
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id) on delete set null,
  recorded_name text,
  primary key (student_id, document_id)
);
create index on public.student_documents(document_id);
create index on public.student_documents(school_id);
create index on public.student_documents(academic_year_id);

create table public.document_reminders (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  channel text not null check (channel in ('message','whatsapp')),
  items text[] not null,
  deadline date,
  sent_at timestamptz not null default now(),
  sent_by uuid references auth.users(id) on delete set null,
  sent_name text
);
create index on public.document_reminders(student_id, sent_at desc);
create index on public.document_reminders(school_id);

create function public.check_required_document() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.level_id is not null and (select school_id from levels where id = new.level_id) is distinct from new.school_id then
    raise exception 'Niveau d''un autre établissement'; end if;
  return new;
end $$;
create trigger check_required_document before insert or update on public.required_documents for each row execute function public.check_required_document();
create trigger audit after insert or update on public.required_documents for each row execute function public.audit_trigger();

alter table public.required_documents enable row level security;
alter table public.student_documents enable row level security;
alter table public.document_reminders enable row level security;
create policy required_documents_read on public.required_documents for select to authenticated using (public.is_school_admin(school_id));
create policy required_documents_add on public.required_documents for insert to authenticated with check (public.is_school_admin(school_id));
create policy required_documents_edit on public.required_documents for update to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
-- Pointage et relances : écriture par fonction seulement. Les familles lisent par my_documents.
create policy student_documents_read on public.student_documents for select to authenticated using (public.is_school_admin(school_id));
create policy document_reminders_read on public.document_reminders for select to authenticated using (public.is_school_admin(school_id));

-- Une ligne par élève inscrit cette année et par pièce qui le concerne. Interne : aucun contrôle de droit ici.
create function public.document_lines(p_school uuid, p_student uuid default null)
returns table (student_id uuid, class_id uuid, document_id uuid, label text, detail text, "position" int, status text, recorded_at timestamptz, recorded_name text)
language sql stable security definer set search_path = public as $$
  select e.student_id, e.class_id, d.id, d.label, d.detail, d.position, coalesce(sd.status, 'manquant'), sd.recorded_at, sd.recorded_name
  from enrollments e
  join academic_years y on y.id = e.academic_year_id and y.is_current
  join students s on s.id = e.student_id and s.status = 'actif'
  join classes c on c.id = e.class_id
  join required_documents d on d.school_id = e.school_id and d.active
    and (d.level_id is null or d.level_id = c.level_id) and not (d.new_only and e.kind = 'reinscription')
  left join student_documents sd on sd.student_id = e.student_id and sd.document_id = d.id and (not d.yearly or sd.academic_year_id = y.id)
  where e.school_id = p_school and e.status = 'actif' and (p_student is null or e.student_id = p_student)
$$;

-- Tous les élèves inscrits, avec ce qui manque et qui prévenir
create function public.document_overview(p_school uuid)
returns table (student_id uuid, first_name text, last_name text, matricule text, class_id uuid, class_name text,
  required int, missing_count int, missing jsonb, contacts jsonb, reminders int, last_reminder timestamptz, last_channel text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare v_adult boolean;
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  select school_type in ('superieur','formation_pro') into v_adult from schools where id = p_school;
  return query
  with l as (
    select dl.student_id as sid, dl.class_id as cid, count(*)::int as n, (count(*) filter (where dl.status = 'manquant'))::int as m,
      coalesce(jsonb_agg(jsonb_build_object('id', dl.document_id, 'label', dl.label) order by dl.position, dl.label) filter (where dl.status = 'manquant'), '[]') as miss
    from public.document_lines(p_school) dl group by 1, 2
  ), fam as (
    select sp.student_id as sid, jsonb_agg(jsonb_build_object('parent_id', p.id, 'name', p.first_name || ' ' || upper(p.last_name), 'phone', p.phone,
        'relationship', sp.relationship, 'account', m.user_id is not null) order by p.last_name, p.first_name, p.id) as j
    from student_parents sp join parents p on p.id = sp.parent_id
    left join memberships m on m.user_id = p.user_id and m.school_id = p_school and m.role = 'parent' and m.active
    where p.school_id = p_school group by 1
  ), rem as (
    select r.student_id as sid, count(*)::int as n, max(r.sent_at) as at, (array_agg(r.channel order by r.sent_at desc))[1] as ch
    from document_reminders r where r.school_id = p_school group by 1
  )
  select s.id, s.first_name, s.last_name, s.matricule, c.id, c.name, l.n, l.m, l.miss,
    case when v_adult then jsonb_build_array(jsonb_build_object('parent_id', null, 'name', s.first_name || ' ' || upper(s.last_name), 'phone', s.phone, 'relationship', 'étudiant',
      'account', exists (select 1 from memberships m where m.user_id = s.user_id and m.school_id = p_school and m.role = 'student' and m.active)))
    else coalesce(fam.j, '[]') end,
    coalesce(rem.n, 0), rem.at, rem.ch
  from l join students s on s.id = l.sid join classes c on c.id = l.cid join levels lv on lv.id = c.level_id left join fam on fam.sid = l.sid left join rem on rem.sid = l.sid
  order by lv.sort_order, c.name, s.last_name, s.first_name, s.id;
end $$;

-- Pièces d'un élève (fiche) ou d'une classe (pointage)
create function public.document_status(p_school uuid, p_student uuid default null, p_class uuid default null)
returns table (student_id uuid, document_id uuid, label text, detail text, status text, recorded_at timestamptz, recorded_name text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  return query select l.student_id, l.document_id, l.label, l.detail, l.status, l.recorded_at, l.recorded_name
    from public.document_lines(p_school, p_student) l where p_class is null or l.class_id = p_class order by l.student_id, l.position, l.label;
end $$;

-- p_rows : [{"s": élève, "d": pièce, "v": "recu" | "dispense" | "manquant"}]
create function public.mark_documents(p_school uuid, p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_year uuid; n int := jsonb_array_length(p_rows);
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if n > 3000 then raise exception 'Trop de lignes à la fois'; end if;
  select id into v_year from academic_years where school_id = p_school and is_current;
  if v_year is null then raise exception 'Aucune année scolaire en cours'; end if;
  if exists (select 1 from jsonb_to_recordset(p_rows) as x(s uuid, d uuid, v text)
    where x.v is null or x.v not in ('recu','dispense','manquant')
      or not exists (select 1 from students where id = x.s and school_id = p_school)
      or not exists (select 1 from required_documents where id = x.d and school_id = p_school)) then
    raise exception 'Élève ou pièce d''un autre établissement'; end if;
  delete from student_documents sd using jsonb_to_recordset(p_rows) as x(s uuid, d uuid, v text)
    where sd.student_id = x.s and sd.document_id = x.d and x.v = 'manquant';
  insert into student_documents (student_id, document_id, school_id, status, academic_year_id, recorded_by, recorded_name)
  select distinct on (x.s, x.d) x.s, x.d, p_school, x.v, v_year, auth.uid(), (select nullif(full_name, '') from profiles where id = auth.uid())
  from jsonb_to_recordset(p_rows) as x(s uuid, d uuid, v text) where x.v <> 'manquant'
  on conflict (student_id, document_id) do update set status = excluded.status, academic_year_id = excluded.academic_year_id,
    recorded_at = now(), recorded_by = excluded.recorded_by, recorded_name = excluded.recorded_name;
  return n;
end $$;

-- Texte de la relance : le même dans la messagerie et sur WhatsApp. Null si le dossier est complet. Interne.
create function public.document_message(p_student uuid, p_deadline date) returns text
language sql stable security definer set search_path = public as $$
  select 'Bonjour,' || E'\n\n' || case when sc.school_type in ('superieur','formation_pro') then 'Il manque des documents dans votre dossier'
      else 'Il manque des documents dans le dossier de ' || s.first_name || ' ' || upper(s.last_name) end
    || ' (' || (select c.name from enrollments e join academic_years y on y.id = e.academic_year_id and y.is_current join classes c on c.id = e.class_id where e.student_id = s.id and e.status = 'actif') || ') :' || E'\n'
    || string_agg('- ' || l.label || coalesce(' : ' || nullif(trim(l.detail), ''), ''), E'\n' order by l.position, l.label) || E'\n\n'
    || 'Merci de les remettre à l''administration' || coalesce(' avant le ' || to_char(p_deadline, 'DD/MM/YYYY'), ' dès que possible') || '. '
    || 'Si vous les avez déjà remis, dites-le-nous.' || E'\n\n' || sc.name
  from students s join schools sc on sc.id = s.school_id join public.document_lines(s.school_id, s.id) l on l.status = 'manquant'
  where s.id = p_student group by s.id, sc.id
$$;

-- Relance par la messagerie : un message par responsable qui a un compte, dans la même conversation d'une fois sur l'autre.
-- Une famille relancée depuis moins de p_min_days jours est laissée tranquille (au moins 1 : jamais deux fois le même jour).
create function public.remind_documents(p_school uuid, p_students uuid[], p_deadline date default null, p_min_days int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid; f record; v_text text; v_conv uuid; v_n int; v_name text; today date := (now() at time zone 'Africa/Dakar')::date;
  sent int := 0; no_account int := 0; recent int := 0; complete int := 0;
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if coalesce(cardinality(p_students), 0) not between 1 and 500 then raise exception 'Choisissez de 1 à 500 élèves'; end if;
  if p_deadline < today then raise exception 'La date limite est déjà passée'; end if;
  if exists (select 1 from unnest(p_students) x where not exists (select 1 from students where id = x and school_id = p_school)) then
    raise exception 'Élève d''un autre établissement'; end if;
  perform pg_advisory_xact_lock(hashtext('documents' || p_school::text));  -- deux clics en même temps : un seul envoi
  select coalesce(nullif(p.full_name, ''), 'Administration') || coalesce(' (' || m.staff_title || ')', '') into v_name
    from profiles p left join memberships m on m.user_id = p.id and m.school_id = p_school and m.role = 'admin' where p.id = auth.uid();
  for v in select distinct x from unnest(p_students) x loop
    v_text := public.document_message(v, p_deadline);
    if v_text is null then complete := complete + 1; continue; end if;
    if exists (select 1 from document_reminders where student_id = v and channel = 'message'
      and (sent_at at time zone 'Africa/Dakar')::date > today - greatest(coalesce(p_min_days, 1), 1)) then recent := recent + 1; continue; end if;
    v_n := 0;
    for f in select distinct on (a.user_id) a.user_id, a.name from public.student_family_accounts(v) a loop
      select id into v_conv from conversations where student_id = v and family_user_id = f.user_id and recipient = 'administration'
        and subject = 'Documents à fournir' order by last_message_at desc limit 1;
      if v_conv is null then
        insert into conversations (school_id, student_id, family_user_id, family_name, recipient, subject)
        values (p_school, v, f.user_id, f.name, 'administration', 'Documents à fournir') returning id into v_conv;
      end if;
      insert into messages (conversation_id, sender_id, sender_side, sender_name, body) values (v_conv, auth.uid(), 'ecole', coalesce(v_name, 'Administration'), v_text);
      update conversations set last_message_at = now() where id = v_conv;
      v_n := v_n + 1;
    end loop;
    if v_n = 0 then no_account := no_account + 1; continue; end if;
    insert into document_reminders (school_id, student_id, channel, items, deadline, sent_by, sent_name)
    select p_school, v, 'message', array_agg(l.label order by l.position, l.label), p_deadline, auth.uid(), v_name from public.document_lines(p_school, v) l where l.status = 'manquant';
    sent := sent + 1;
  end loop;
  return jsonb_build_object('sent', sent, 'no_account', no_account, 'recent', recent, 'complete', complete);
end $$;

-- Relance par WhatsApp, pour une famille sans compte : le message est préparé et noté, la personne l'envoie elle-même.
-- p_parent null : l'étudiant lui-même (après le bac)
create function public.whatsapp_reminder(p_student uuid, p_parent uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st students; v_phone text; v_text text;
begin
  select * into st from students where id = p_student;
  if st.id is null or not public.is_school_admin(st.school_id) then raise exception 'Action non autorisée'; end if;
  if p_parent is not null then
    select p.phone into v_phone from parents p join student_parents sp on sp.parent_id = p.id and sp.student_id = st.id where p.id = p_parent;
  elsif (select school_type in ('superieur','formation_pro') from schools where id = st.school_id) then v_phone := st.phone; end if;
  if nullif(trim(v_phone), '') is null then raise exception 'Aucun numéro de téléphone enregistré'; end if;
  v_text := public.document_message(p_student, null);
  if v_text is null then raise exception 'Le dossier est complet'; end if;
  insert into document_reminders (school_id, student_id, channel, items, sent_by, sent_name)
  select st.school_id, st.id, 'whatsapp', array_agg(l.label order by l.position, l.label), auth.uid(), (select nullif(full_name, '') from profiles where id = auth.uid())
  from public.document_lines(st.school_id, st.id) l where l.status = 'manquant';
  return jsonb_build_object('phone', v_phone, 'text', v_text);
end $$;

-- Ce que voit le responsable (parent, ou étudiant après le bac). Une pièce dont l'élève est dispensé n'apparaît pas.
create function public.my_documents()
returns table (school_id uuid, student_id uuid, document_id uuid, label text, detail text, status text, recorded_at timestamptz, deadline date)
language sql stable security definer set search_path = public as $$
  select s.school_id, s.id, l.document_id, l.label, l.detail, l.status, l.recorded_at,
    case when l.status = 'manquant' then (select r.deadline from document_reminders r where r.student_id = s.id and l.label = any(r.items) and r.channel = 'message' order by r.sent_at desc limit 1) end
  from students s cross join lateral public.document_lines(s.school_id, s.id) l
  where s.id in (select public.my_responsible_student_ids()) and l.status <> 'dispense'
  order by s.first_name, s.id, l.position, l.label
$$;

-- ---------------------------------------------------------------------
-- Démonstration : données fictives, remises à zéro chaque nuit avec le reste
-- ---------------------------------------------------------------------
create function public.demo_documents(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid; yr uuid;
begin
  if not exists (select 1 from schools where id = p_school and code like 'DEMO%') or exists (select 1 from required_documents where school_id = p_school) then return; end if;
  select user_id into u from memberships where school_id = p_school and role = 'admin' order by staff_title limit 1;
  select id into yr from academic_years where school_id = p_school and is_current;
  insert into required_documents (school_id, label, detail, yearly, position) values
    (p_school, 'Extrait de naissance', 'Original de moins de trois mois', false, 1),
    (p_school, 'Photos d''identité', 'Quatre photos récentes', true, 2),
    (p_school, 'Bulletins de l''année précédente', 'Photocopies', false, 3),
    (p_school, 'Photocopie de la pièce d''identité du parent', null, false, 4);
  insert into student_documents (student_id, document_id, school_id, status, academic_year_id, recorded_at, recorded_by, recorded_name)
  select l.student_id, l.document_id, p_school, 'recu', yr, now() - interval '40 days', u, 'Secrétariat'
  from public.document_lines(p_school) l join students s on s.id = l.student_id
  where case when s.last_name = 'Diop' then l.position > 1 else (hashtext(s.matricule || l.position) & 7) > 0 end;
  insert into document_reminders (school_id, student_id, channel, items, sent_at, sent_by, sent_name)
  select p_school, l.student_id, 'whatsapp', array_agg(l.label order by l.position), now() - interval '9 days', u, 'Secrétariat'
  from public.document_lines(p_school) l join students s on s.id = l.student_id where l.status = 'manquant' and s.last_name <> 'Diop' and hashtext(s.matricule) & 3 = 0 group by l.student_id;
end $$;

alter function public.demo_modules(uuid) rename to demo_modules_administration;
create function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.demo_modules_administration(p_school);
  perform public.demo_documents(p_school);
end $$;
select public.demo_documents(id) from public.schools where code = 'DEMO-LYC';

-- ---------------------------------------------------------------------
-- Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.check_required_document(), public.document_lines(uuid, uuid), public.document_message(uuid, date),
  public.demo_documents(uuid), public.demo_modules(uuid), public.demo_modules_administration(uuid) from public, anon, authenticated;
grant execute on function public.demo_modules(uuid), public.demo_documents(uuid) to service_role;
do $$
declare f text;
begin
  foreach f in array array['document_overview(uuid)','document_status(uuid, uuid, uuid)','mark_documents(uuid, jsonb)',
    'remind_documents(uuid, uuid[], date, int)','whatsapp_reminder(uuid, uuid)','my_documents()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
