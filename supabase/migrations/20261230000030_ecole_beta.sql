-- =====================================================================
-- Version bêta : écoles d'essai remplies de personnes fictives, et avis des testeurs
-- Une école d'essai a son propre code (série 9001+, is_demo). Quand l'école démarre pour de vrai, on crée
-- un établissement neuf : aucune donnée fictive ne se mélange aux vraies.
-- =====================================================================
alter table public.schools add column beta boolean not null default false;
alter table public.schools add constraint schools_beta_fictive check (not beta or is_demo);

-- 1. Remplissage : Super Admin seulement, école d'essai encore vide ---------------------------------
create function public.fill_beta_school(p_school uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare
  sc schools; adult boolean; yr uuid; y int; v_start date; today date := (now() at time zone 'Africa/Dakar')::date;
  c record; x record; st uuid; pa uuid; ev uuid; g text; ln text; n int := 0; i int; k int; idx int; ci int := 0;
  subj uuid[]; prof uuid[]; labels text[]; codes text[]; v_time text[][] := array[['08:00','10:00'],['10:00','12:00'],['15:00','17:00']];
  noms text[] := array['Diop','Ndiaye','Fall','Sow','Ba','Gueye','Diallo','Sy','Faye','Mbaye','Sarr','Cissé','Thiam','Seck','Kane','Niang','Diouf','Camara','Touré','Sall'];
  pf text[] := array['Awa','Fatou','Aminata','Mariama','Khady','Ndeye','Astou','Coumba','Aïssatou','Bineta','Rokhaya','Seynabou'];
  pm text[] := array['Moussa','Mamadou','Ibrahima','Cheikh','Abdoulaye','Ousmane','Modou','Pape','Serigne','Alioune','Babacar','Lamine'];
begin
  if not coalesce(public.is_super_admin(), false) then raise exception 'Action non autorisée'; end if;
  select * into sc from schools where id = p_school for update;
  if sc.id is null or not sc.beta then raise exception 'Réservé aux écoles d''essai'; end if;
  if exists (select 1 from students where school_id = p_school) or exists (select 1 from academic_years where school_id = p_school) then
    raise exception 'Cette école d''essai contient déjà des données'; end if;
  adult := coalesce(sc.school_type, '') in ('superieur', 'formation_pro');

  y := extract(year from today)::int - case when extract(month from today) < 9 then 1 else 0 end;
  v_start := make_date(y, 10, 1);
  insert into academic_years (school_id, label, starts_on, ends_on, is_current)
  values (p_school, y || '-' || (y + 1), v_start, make_date(y + 1, 7, 31), true) returning id into yr;

  if adult then
    insert into levels (school_id, name, sort_order) values (p_school,'Licence 1',1),(p_school,'Licence 2',2),(p_school,'Licence 3',3),(p_school,'Master 1',4);
    insert into classes (school_id, academic_year_id, level_id, name, room, capacity)
    select p_school, yr, l.id, replace(replace(l.name, 'Licence ', 'L'), 'Master ', 'M') || ' Gestion', 'Salle ' || l.sort_order, 45 from levels l where l.school_id = p_school;
    codes := array['COMPTA','ECO','DROIT','MKT','INFO','STAT','ANG','COM'];
    labels := array['Comptabilité','Économie','Droit des affaires','Marketing','Informatique','Statistiques','Anglais','Communication'];
  elsif sc.school_type = 'college' then
    insert into levels (school_id, name, sort_order) values (p_school,'6e',1),(p_school,'5e',2),(p_school,'4e',3),(p_school,'3e',4);
    insert into classes (school_id, academic_year_id, level_id, name, room, capacity)
    select p_school, yr, l.id, l.name || ' A', 'Salle ' || l.sort_order, 45 from levels l where l.school_id = p_school;
  else
    insert into levels (school_id, name, sort_order) values (p_school,'Seconde',1),(p_school,'Première',2),(p_school,'Terminale',3);
    insert into classes (school_id, academic_year_id, level_id, name, room, capacity)
    select p_school, yr, l.id, v.nm, v.room, 45 from (values ('2nde S','Seconde','Salle 1'),('1ère S1','Première','Salle 2'),('Tle S2','Terminale','Salle 3'),('Tle L2','Terminale','Salle 4')) v(nm, lv, room)
    join levels l on l.school_id = p_school and l.name = v.lv;
  end if;
  if not adult then
    codes := array['FR','MATH','PC','SVT','HG','ANG','ESP','EPS'];
    labels := array['Français','Mathématiques','Sciences physiques','SVT','Histoire-Géographie','Anglais','Espagnol','EPS'];
  end if;

  -- Un enseignant fictif par matière, sans compte ni téléphone : l'école ouvre ceux qu'elle veut essayer
  for i in 1..8 loop
    insert into subjects (school_id, code, name) values (p_school, codes[i], labels[i]) returning id into st;
    subj := subj || st;
    insert into teachers (school_id, matricule, first_name, last_name, gender, specialty, hired_on)
    values (p_school, 'ENS-' || lpad(i::text, 3, '0'), case when i % 2 = 1 then pm[i] else pf[i] end, noms[i * 2], (case when i % 2 = 1 then 'M' else 'F' end)::gender, labels[i], v_start - 365) returning id into st;
    prof := prof || st;
  end loop;

  for c in select cl.id, cl.name, l.sort_order from classes cl join levels l on l.id = cl.level_id where cl.school_id = p_school order by l.sort_order, cl.name loop
    for i in 1..8 loop
      insert into class_subjects (school_id, class_id, subject_id, teacher_id, coefficient) values (p_school, c.id, subj[i], prof[i], case when i <= 2 then 4 when i <= 5 then 3 when i < 8 then 2 else 1 end);
    end loop;
    -- Décalage d'une classe à l'autre : un enseignant n'a jamais deux cours à la même heure
    idx := 0;
    for i in 1..5 loop for k in 1..3 loop
      continue when i = 3 and k = 3;
      insert into timetable_slots (school_id, class_id, subject_id, teacher_id, weekday, starts, ends, room)
      values (p_school, c.id, subj[1 + (idx + ci * 2) % 8], prof[1 + (idx + ci * 2) % 8], i, v_time[k][1]::time, v_time[k][2]::time, 'Salle ' || (ci + 1));
      idx := idx + 1;
    end loop; end loop;

    for i in 1..15 loop
      n := n + 1; g := case when n % 2 = 0 then 'F' else 'M' end; ln := noms[1 + (n * 7) % 20];
      insert into students (school_id, first_name, last_name, gender, birth_date, birth_place)
      values (p_school, case when g = 'F' then pf[1 + (n * 5) % 12] else pm[1 + (n * 5) % 12] end, ln, g::gender,
        make_date(y - (case when adult then 18 when sc.school_type = 'college' then 11 else 15 end) - c.sort_order, 1 + n % 12, 1 + (n * 3) % 28), 'Dakar') returning id into st;
      insert into enrollments (school_id, student_id, class_id, academic_year_id, kind) values (p_school, st, c.id, yr, case when c.sort_order = 1 then 'inscription' else 'reinscription' end);
      if not adult then
        insert into parents (school_id, first_name, last_name, civility) values (p_school, case when n % 3 = 0 then pf[1 + (n * 3) % 12] else pm[1 + (n * 3) % 12] end, ln, case when n % 3 = 0 then 'Mme' else 'M' end) returning id into pa;
        insert into student_parents (student_id, parent_id, relationship) values (st, pa, case when n % 3 = 0 then 'mère' else 'père' end);
      end if;
      if n % 4 = 0 then
        insert into attendance (school_id, student_id, class_id, kind, day, starts, ends, justified) values (p_school, st, c.id, 'absence', today - (1 + n % 25), '08:00', '12:00', n % 8 = 0);
      elsif n % 5 = 0 then
        insert into attendance (school_id, student_id, class_id, kind, day, starts, minutes, justified) values (p_school, st, c.id, 'retard', today - (1 + n % 25), '08:00', 5 + n % 20, false);
      end if;
    end loop;

    for i in 1..8 loop for k in 0..1 loop
      insert into evaluations (school_id, class_id, subject_id, teacher_id, title, eval_date, period, out_of, coefficient, published)
      values (p_school, c.id, subj[i], prof[i], (array['Interrogation écrite','Devoir surveillé n°1'])[k + 1], today - 40 + k * 25 + i, 1, 20, k + 1, true) returning id into ev;
      insert into grades (evaluation_id, student_id, school_id, value, status)
      select ev, e.student_id, p_school, (6 + (hashtext(e.student_id::text) & 7) + (hashtext(e.student_id::text || ev::text) & 7))::numeric, 'note' from enrollments e where e.class_id = c.id;
    end loop; end loop;
    ci := ci + 1;
  end loop;

  -- Frais et paiements fictifs : deux élèves sur trois sont à jour
  insert into fee_items (school_id, academic_year_id, label, amount_xof, due_on) values (p_school, yr, 'Frais d''inscription', 50000, v_start);
  for i in 0..8 loop
    insert into fee_items (school_id, academic_year_id, label, amount_xof, due_on) values (p_school, yr, 'Mensualité ' || (i + 1) || ' sur 9', 35000, (v_start + make_interval(months => i))::date + 9);
  end loop;
  for x in select b.student_id, row_number() over (order by b.student_id) as rn,
      (select coalesce(sum(f.amount_xof), 0) from fee_items f where f.school_id = p_school and f.due_on < today)::int as due
    from enrollments b where b.school_id = p_school loop
    if x.due > 0 then
      insert into fee_payments (school_id, student_id, academic_year_id, receipt_no, amount_xof, method, paid_on, recorded_name)
      values (p_school, x.student_id, yr, public.next_receipt(p_school), case when x.rn % 3 = 0 then least(50000, x.due) else x.due end, 'especes', least(greatest(v_start, today - 5), today), 'Données fictives');
    end if;
  end loop;
  insert into announcements (school_id, title, audience, published_at, body)
  values (p_school, 'Bienvenue dans l''école d''essai', 'tous', now(), 'Toutes les personnes de cette école sont fictives. Essayez librement chaque page, puis dites-nous ce qui manque avec le bouton « Donner mon avis ».');
  update schools set onboarding_done = true, onboarding_step = 10 where id = p_school;
  insert into audit_logs (school_id, actor_id, action, entity, entity_id, details) values (p_school, auth.uid(), 'INSERT', 'schools', p_school, jsonb_build_object('beta', n));
  return n;
end $$;
revoke all on function public.fill_beta_school(uuid) from public, anon;
grant execute on function public.fill_beta_school(uuid) to authenticated;

-- 2. Avis des testeurs -----------------------------------------------------------------------------
create table public.beta_feedback (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  profile text not null,
  page text,
  kind text not null check (kind in ('probleme', 'idee', 'bien')),
  message text not null check (length(trim(message)) between 5 and 2000),
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index beta_feedback_school on public.beta_feedback (school_id, created_at desc);
create index beta_feedback_user on public.beta_feedback (user_id, created_at);
alter table public.beta_feedback enable row level security;
revoke all on public.beta_feedback from anon, authenticated;
grant select on public.beta_feedback to authenticated;
grant update (handled_at) on public.beta_feedback to authenticated;
grant all on public.beta_feedback to service_role;
create policy beta_feedback_super on public.beta_feedback for select to authenticated using ((select public.is_super_admin()));
create policy beta_feedback_handle on public.beta_feedback for update to authenticated using ((select public.is_super_admin())) with check ((select public.is_super_admin()));

create function public.send_beta_feedback(p_school uuid, p_kind text, p_message text, p_page text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_profile text;
begin
  select case m.role when 'admin' then coalesce(m.staff_title, m.staff_role, 'Administration') when 'teacher' then 'Enseignant' when 'parent' then 'Parent/Tuteur' else 'Élève' end into v_profile
  from memberships m join schools s on s.id = m.school_id
  where m.user_id = auth.uid() and m.school_id = p_school and m.active and s.beta and s.status <> 'suspendu' order by m.role limit 1;
  if v_profile is null then raise exception 'Action non autorisée'; end if;
  if (select count(*) from beta_feedback where user_id = auth.uid() and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Vous avez déjà envoyé 30 avis aujourd''hui. Merci ! Réessayez demain.'; end if;
  insert into beta_feedback (school_id, user_id, profile, page, kind, message)
  values (p_school, auth.uid(), v_profile, left(p_page, 200), p_kind, trim(p_message));
end $$;
revoke all on function public.send_beta_feedback(uuid, text, text, text) from public, anon;
grant execute on function public.send_beta_feedback(uuid, text, text, text) to authenticated;
