-- =====================================================================
-- Accès distincts dans l'équipe de l'établissement + notes médicales restreintes
--   direction      : tout, y compris l'équipe et la suppression définitive d'un dossier
--   administration : gestion courante (élèves, classes, notes, messages, frais…)
--   surveillant    : absences et retards ; consulte élèves, familles et emplois du temps
--   comptable      : frais, paiements, factures ; consulte élèves et familles
-- is_school_admin() ne couvre plus que direction et administration : toute règle existante
-- ferme donc d'elle-même l'accès aux deux nouveaux profils, sauf ouverture explicite ci-dessous.
-- =====================================================================

-- 1. Niveau d'accès de chaque membre de l'équipe ------------------------------------------------
alter table public.memberships add column staff_role text;

/** Accès déduit de la fonction affichée, quand il n'est pas précisé. */
create function public.staff_role_for(p_title text) returns text
language sql immutable set search_path = public as $$
  select case
    when p_title ~* '^\s*(proviseur|principal|directeur|directrice|direction)' then 'direction'
    when p_title ~* 'surveillan' then 'surveillant'
    when p_title ~* '(comptab|intendan)' then 'comptable'
    else 'administration' end
$$;

update public.memberships set staff_role = public.staff_role_for(staff_title) where role = 'admin';
-- Chaque établissement garde au moins une direction active : à défaut, son plus ancien membre actif
update public.memberships m set staff_role = 'direction'
where m.id in (
  select distinct on (x.school_id) x.id from public.memberships x
  where x.role = 'admin' and x.active and not exists (
    select 1 from public.memberships d where d.school_id = x.school_id and d.staff_role = 'direction' and d.active)
  order by x.school_id, x.created_at, x.id);

alter table public.memberships add constraint memberships_staff_role_check check (
  (role = 'admin' and staff_role is not null and staff_role in ('direction', 'administration', 'surveillant', 'comptable'))
  or (role <> 'admin' and staff_role is null));

create function public.default_staff_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role <> 'admin' then new.staff_role := null;
  elsif new.staff_role is null then
    new.staff_role := case when exists (select 1 from memberships where school_id = new.school_id and staff_role = 'direction' and active)
      then public.staff_role_for(new.staff_title) else 'direction' end;
  end if;
  return new;
end $$;
create trigger default_staff_role before insert or update of role, staff_role on public.memberships
  for each row execute function public.default_staff_role();

-- 2. Fonctions de droits ------------------------------------------------------------------------
create function public.has_staff_role(p_school uuid, p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m join public.schools s on s.id = m.school_id
    where m.user_id = auth.uid() and m.school_id = p_school and m.active
      and m.role = 'admin' and m.staff_role = any(p_roles) and s.status <> 'suspendu')
$$;
create or replace function public.is_school_admin(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_staff_role(p_school, array['direction', 'administration'])
$$;
create function public.is_school_direction(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_staff_role(p_school, array['direction'])
$$;
create function public.is_school_staff(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_staff_role(p_school, array['direction', 'administration', 'surveillant', 'comptable'])
$$;
create function public.can_manage_attendance(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_staff_role(p_school, array['direction', 'administration', 'surveillant'])
$$;
create function public.can_manage_fees(p_school uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_staff_role(p_school, array['direction', 'administration', 'comptable'])
$$;
revoke all on function public.staff_role_for(text), public.default_staff_role() from public, anon, authenticated;
revoke all on function public.has_staff_role(uuid, text[]), public.is_school_direction(uuid), public.is_school_staff(uuid),
  public.can_manage_attendance(uuid), public.can_manage_fees(uuid) from public, anon;
grant execute on function public.has_staff_role(uuid, text[]), public.is_school_direction(uuid), public.is_school_staff(uuid),
  public.can_manage_attendance(uuid), public.can_manage_fees(uuid) to authenticated, service_role;

-- 3. Ce qui s'ouvre au surveillant et au comptable ----------------------------------------------
alter policy students_read on public.students using (
  public.is_school_staff(school_id) or public.has_support_access(school_id)
  or id in (select public.my_taught_student_ids()) or id in (select public.my_family_student_ids()));
alter policy enrollments_read on public.enrollments using (
  public.is_school_staff(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids()) or student_id in (select public.my_family_student_ids()));
alter policy parents_read on public.parents using (
  public.is_school_staff(school_id) or public.has_support_access(school_id) or user_id = auth.uid());
alter policy student_parents_read on public.student_parents using (
  student_id in (select public.my_family_student_ids())
  or exists (select 1 from public.students s where s.id = student_parents.student_id
    and (public.is_school_staff(s.school_id) or public.has_support_access(s.school_id))));

-- Surveillant : absences et retards, emplois du temps en lecture
alter policy attendance_admin on public.attendance using (public.can_manage_attendance(school_id)) with check (public.can_manage_attendance(school_id));
alter policy attendance_read on public.attendance using (
  public.can_manage_attendance(school_id) or public.has_support_access(school_id)
  or student_id in (select public.my_family_student_ids()) or student_id in (select public.my_taught_student_ids()));
alter policy slots_read on public.timetable_slots using (
  public.can_manage_attendance(school_id) or public.has_support_access(school_id) or teacher_id in (select public.my_teacher_ids())
  or class_id in (select public.my_teaching_class_ids()) or class_id in (select public.my_family_class_ids()));
alter policy class_subjects_read on public.class_subjects using (
  public.can_manage_attendance(school_id) or public.has_support_access(school_id)
  or class_id in (select public.my_teaching_class_ids()) or class_id in (select public.my_family_class_ids()));
alter policy teachers_read on public.teachers using (
  public.can_manage_attendance(school_id) or public.has_support_access(school_id) or public.has_role(school_id, array['teacher']::public.app_role[])
  or id in (select cs.teacher_id from public.class_subjects cs where cs.class_id in (select public.my_family_class_ids())));

-- Comptable : frais, paiements reçus, factures ÉcoleConnect
alter policy fee_items_admin on public.fee_items using (public.can_manage_fees(school_id)) with check (public.can_manage_fees(school_id));
alter policy fee_adjustments_admin on public.fee_adjustments using (public.can_manage_fees(school_id)) with check (public.can_manage_fees(school_id));
alter policy fee_payments_read on public.fee_payments using (
  public.can_manage_fees(school_id) or student_id in (select public.my_responsible_student_ids()));
alter policy invoices_school on public.invoices using (public.can_manage_fees(school_id));

create or replace function public.record_fee_payment(p_student uuid, p_amount integer, p_method text, p_paid_on date, p_reference text default null, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_school uuid; v_year uuid; v_id uuid;
begin
  select school_id into v_school from students where id = p_student;
  if v_school is null or not public.can_manage_fees(v_school) then raise exception 'Action non autorisée'; end if;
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
  if not coalesce(public.can_manage_fees((select school_id from fee_payments where id = p_id)), false) then raise exception 'Action non autorisée'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Indiquez le motif de l''annulation'; end if;
  update fee_payments set cancelled_at = now(), cancelled_by = auth.uid(), cancel_reason = trim(p_reason) where id = p_id and cancelled_at is null;
  if not found then raise exception 'Ce paiement est déjà annulé'; end if;
end $$;

create or replace function public.student_balances(p_school uuid)
returns table(student_id uuid, class_id uuid, class_name text, total bigint, due_now bigint, paid bigint)
language sql stable security definer set search_path = public as $$
  with allowed as (
    select e.student_id, e.class_id, c.name, c.level_id, e.academic_year_id from enrollments e
    join academic_years y on y.id = e.academic_year_id and y.is_current
    join classes c on c.id = e.class_id
    where e.school_id = p_school and e.status = 'actif'
      and ((select public.can_manage_fees(p_school)) or e.student_id in (select public.my_responsible_student_ids()))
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

-- 4. Réservé à la direction ---------------------------------------------------------------------
-- L'équipe : seule la direction ajoute, modifie ou retire un accès, et jamais le sien
-- (il reste donc toujours une direction).
create policy staff_insert_direction on public.memberships as restrictive for insert to authenticated
  with check (role <> 'admin' or public.is_super_admin() or (public.is_school_direction(school_id) and user_id <> auth.uid()));
create policy staff_update_direction on public.memberships as restrictive for update to authenticated
  using (role <> 'admin' or public.is_super_admin() or (public.is_school_direction(school_id) and user_id <> auth.uid()))
  with check (role <> 'admin' or public.is_super_admin() or (public.is_school_direction(school_id) and user_id <> auth.uid()));
create policy staff_delete_direction on public.memberships as restrictive for delete to authenticated
  using (role <> 'admin' or public.is_super_admin() or (public.is_school_direction(school_id) and user_id <> auth.uid()));

create policy students_delete_direction on public.students as restrictive for delete to authenticated
  using (public.is_school_direction(school_id));

create or replace function public.school_reset_password(p_school uuid, p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = public, extensions, auth as $$
begin
  if not public.is_school_admin(p_school) then raise exception 'Action non autorisée'; end if;
  if public.is_demo_account() then raise exception 'Action désactivée dans la démonstration'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'Mot de passe trop court'; end if;
  if not exists (select 1 from public.memberships where school_id = p_school and user_id = p_user) then
    raise exception 'Compte introuvable dans votre établissement'; end if;
  -- Sans cette règle, l'administration pourrait prendre le compte de la direction
  if not public.is_school_direction(p_school)
     and exists (select 1 from public.memberships where school_id = p_school and user_id = p_user and role = 'admin') then
    raise exception 'Seule la direction peut réinitialiser le compte d''un membre de l''équipe'; end if;
  if exists (select 1 from public.memberships where user_id = p_user and school_id <> p_school)
     or exists (select 1 from public.profiles where id = p_user and is_super_admin) then
    raise exception 'Compte partagé avec un autre établissement'; end if;
  if exists (select 1 from public.students s where s.school_id = p_school and s.user_id = p_user and public.student_login_withheld(s.id)) then
    raise exception 'Élève mineur : enregistrez d''abord la demande d''un parent/tuteur.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_user;
end $$;

-- 5. Notes médicales : hors de la fiche élève, que les enseignants de la classe peuvent lire --------
create table public.student_medical (
  student_id uuid primary key references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  notes text not null check (length(trim(notes)) between 1 and 2000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
create index student_medical_school on public.student_medical (school_id);
create index student_medical_updated_by on public.student_medical (updated_by);
alter table public.student_medical enable row level security;
revoke all on public.student_medical from anon, authenticated;
grant select, insert, update, delete on public.student_medical to authenticated;
grant all on public.student_medical to service_role;
create policy student_medical_read on public.student_medical for select to authenticated using (public.can_manage_attendance(school_id));
create policy student_medical_insert on public.student_medical for insert to authenticated with check (public.is_school_admin(school_id));
create policy student_medical_update on public.student_medical for update to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy student_medical_delete on public.student_medical for delete to authenticated using (public.is_school_admin(school_id));

-- L'école est toujours celle de l'élève, quoi qu'envoie l'appelant
create function public.stamp_student_medical() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.school_id := (select school_id from students where id = new.student_id);
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;
create trigger stamp_student_medical before insert or update on public.student_medical for each row execute function public.stamp_student_medical();

-- Le journal garde la trace de la modification, jamais le contenu médical
create function public.audit_student_medical() returns trigger
language plpgsql security definer set search_path = public as $$
declare r public.student_medical := coalesce(new, old);
begin
  -- Élève ou école en cours de suppression : la suppression elle-même est déjà journalisée
  if exists (select 1 from students where id = r.student_id) then
    insert into audit_logs (school_id, actor_id, action, entity, entity_id, details)
    values (r.school_id, auth.uid(), tg_op, 'student_medical', r.student_id, '{}'::jsonb);
  end if;
  return null;
end $$;
create trigger audit after insert or update or delete on public.student_medical for each row execute function public.audit_student_medical();
revoke all on function public.stamp_student_medical(), public.audit_student_medical() from public, anon, authenticated;

insert into public.student_medical (student_id, school_id, notes)
select id, school_id, left(trim(medical_notes), 2000) from public.students where trim(coalesce(medical_notes, '')) <> '';
-- L'ancienne colonne est vidée et verrouillée ; elle sera retirée dans une migration ultérieure.
alter table public.students disable trigger audit;
update public.students set medical_notes = null where medical_notes is not null;
alter table public.students enable trigger audit;
alter table public.students add constraint students_medical_moved check (medical_notes is null);

-- 6. Démonstration : un surveillant et une comptable ------------------------------------------------
create or replace function public.demo_user(p_email text, p_name text, p_username text) returns uuid
language plpgsql security definer set search_path = public, extensions, auth as $$
declare uid uuid;
begin
  select id into uid from auth.users where email = p_email;
  if uid is null then
    uid := gen_random_uuid();
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', p_email,
      extensions.crypt('Demo2026!', extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object('full_name', p_name, 'username', p_username), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, uid::text, jsonb_build_object('sub', uid::text, 'email', p_email, 'email_verified', true),
      'email', now(), now(), now());
  else
    -- Remet le mot de passe et l'adresse d'origine (un visiteur ne peut pas confisquer la démo)
    update auth.users set encrypted_password = extensions.crypt('Demo2026!', extensions.gen_salt('bf')),
      email_change = '', email_change_token_new = '', banned_until = null where id = uid;
  end if;
  update public.profiles set
    full_name = case p_email when 'proviseur@demo.ecoleconnect.test' then 'Fatou Sall' when 'secretariat@demo.ecoleconnect.test' then 'Mariama Ba' else p_name end,
    username = p_username, is_super_admin = false,
    civility = case split_part(p_email, '@', 1) when 'proviseur' then 'Mme' when 'secretariat' then 'Mme' when 'comptable' then 'Mme'
                            when 'prof.maths' then 'M' when 'parent.diop' then 'M' when 'surveillant' then 'M' end
  where id = uid;
  return uid;
end $$;

create function public.demo_staff(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from schools where id = p_school and is_demo) then raise exception 'Réservé à la démonstration'; end if;
  insert into memberships (school_id, user_id, role, staff_title, staff_role) values
    (p_school, public.demo_user('surveillant@demo.ecoleconnect.test', 'Ibrahima Fall', 'surveillant.demo'), 'admin', 'Surveillant général', 'surveillant'),
    (p_school, public.demo_user('comptable@demo.ecoleconnect.test', 'Ndeye Seck', 'comptable.demo'), 'admin', 'Comptabilité', 'comptable')
  on conflict (school_id, user_id, role) do update set staff_title = excluded.staff_title, staff_role = excluded.staff_role, active = true;
  insert into student_medical (student_id, school_id, notes)
  select id, school_id, 'Asthme : inhalateur dans le cartable. Prévenir la famille en cas de crise.' from students
  where school_id = p_school and first_name = 'Awa' and last_name = 'Diop' and user_id is not null
  on conflict (student_id) do update set notes = excluded.notes;
end $$;
revoke all on function public.demo_staff(uuid) from public, anon, authenticated;
grant execute on function public.demo_staff(uuid) to service_role;

create or replace function public.reset_demo_school() returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare s uuid := public.reset_demo_school_base();
begin
  perform public.demo_modules(s);
  perform public.demo_staff(s);
  delete from public.audit_logs where school_id = s;
  return s;
end $$;

do $$ begin
  perform public.demo_staff(id) from public.schools where code = 'DEMO-LYC' and is_demo;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('demo-comptes', '*/10 * * * *', $job$
  select public.demo_user(e, n, u) from (values
    ('proviseur@demo.ecoleconnect.test','Fatou Sall (Proviseur démo)',null),
    ('secretariat@demo.ecoleconnect.test','Secrétariat (démo)','secretariat'),
    ('surveillant@demo.ecoleconnect.test','Ibrahima Fall','surveillant.demo'),
    ('comptable@demo.ecoleconnect.test','Ndeye Seck','comptable.demo'),
    ('prof.maths@demo.ecoleconnect.test','Ousmane Ndiaye','prof.maths'),
    ('eleve.awa@demo.ecoleconnect.test','Awa Diop','awa.diop'),
    ('parent.diop@demo.ecoleconnect.test','Mamadou Diop','parent.diop')) v(e, n, u)
$job$);
  end if;
end $$;
