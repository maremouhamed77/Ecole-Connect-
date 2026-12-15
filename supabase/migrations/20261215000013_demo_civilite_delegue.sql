-- Démonstration : civilité des comptes (Monsieur / Madame + nom) et déléguée de classe
create or replace function public.demo_user(p_email text, p_name text, p_username text)
returns uuid language plpgsql security definer set search_path = public, extensions, auth as $$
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
    civility = case p_email when 'proviseur@demo.ecoleconnect.test' then 'Mme' when 'secretariat@demo.ecoleconnect.test' then 'Mme'
                            when 'prof.maths@demo.ecoleconnect.test' then 'M' when 'parent.diop@demo.ecoleconnect.test' then 'M' end
  where id = uid;
  return uid;
end $$;

create or replace function public.reset_demo_school()
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare
  old uuid; S uuid; yr uuid; plan uuid; u_admin uuid; u_sec uuid; u_prof uuid; u_eleve uuid; u_parent uuid;
  t_ids uuid[]; c record; x record; e record; ev uuid; n int := 0; i int; k int; g text; st uuid; lvl numeric;
  awa uuid; moussa uuid; par uuid; tle uuid; sec2 uuid; math uuid; t_math uuid; sess uuid; w2 uuid; d int; sl text[];
  noms text[] := array['Diop','Ndiaye','Fall','Sow','Ba','Gueye','Diallo','Sy','Faye','Mbaye','Sarr','Cissé','Thiam','Seck','Kane','Niang','Diouf','Camara','Touré','Sall','Wade','Dieng','Lô','Mbengue'];
  pf text[] := array['Awa','Fatou','Aminata','Mariama','Khady','Ndeye','Astou','Coumba','Aïssatou','Bineta','Rokhaya','Seynabou','Adja','Dior','Yacine'];
  pm text[] := array['Moussa','Mamadou','Ibrahima','Cheikh','Abdoulaye','Ousmane','Modou','Pape','Serigne','Alioune','Babacar','Lamine','Assane','Omar','Saliou'];
  titres text[] := array['Interrogation écrite','Devoir surveillé n°1','Devoir maison','Exposé','Devoir surveillé n°2'];
  creneaux text[][] := array[['08:00','10:00'],['10:00','12:00'],['15:00','17:00']];
  pool uuid[]; pool_t uuid[]; idx int;
begin
  perform setseed(0.42);
  -- 1. Comptes (créés une fois, mot de passe remis à chaque réinitialisation)
  u_admin := demo_user('proviseur@demo.ecoleconnect.test', 'Fatou Sall (Proviseur démo)', null);
  u_sec := demo_user('secretariat@demo.ecoleconnect.test', 'Secrétariat (démo)', 'secretariat');
  u_prof := demo_user('prof.maths@demo.ecoleconnect.test', 'Ousmane Ndiaye', 'prof.maths');
  u_eleve := demo_user('eleve.awa@demo.ecoleconnect.test', 'Awa Diop', 'awa.diop');
  u_parent := demo_user('parent.diop@demo.ecoleconnect.test', 'Mamadou Diop', 'parent.diop');

  -- 2. Supprime l'ancien lycée de démo (cascade) et son journal
  select id into old from schools where code = 'DEMO-LYC';
  if old is not null then
    delete from schools where id = old;
    delete from audit_logs where school_id = old;
  end if;

  select id into plan from plans where code = 'moyen';
  insert into schools (name, code, city, address, school_type, status, plan_id, trial_ends_on, phone, email, is_demo, onboarding_done, onboarding_step)
  values ('Lycée Démo ÉcoleConnect', 'DEMO-LYC', 'Dakar', 'Avenue Fictive, Plateau', 'lycee', 'essai', plan, current_date + 30,
          '+221 33 000 00 00', 'contact@demo.ecoleconnect.test', true, true, 10) returning id into S;
  insert into academic_years (school_id, label, starts_on, ends_on, is_current) values (S, '2026-2027', '2026-10-01', '2027-07-31', true) returning id into yr;
  insert into levels (school_id, name, sort_order) values (S,'Seconde',1),(S,'Première',2),(S,'Terminale',3);
  insert into series (school_id, code, name) values (S,'L','Littéraire (Seconde)'),(S,'S','Scientifique (Seconde)'),(S,'L2','Littéraire L2'),(S,'S1','Scientifique S1'),(S,'S2','Scientifique S2');
  insert into subjects (school_id, code, name) values (S,'FR','Français'),(S,'MATH','Mathématiques'),(S,'PC','Sciences physiques'),(S,'SVT','SVT'),
    (S,'HG','Histoire-Géographie'),(S,'ANG','Anglais'),(S,'PHILO','Philosophie'),(S,'ESP','Espagnol'),(S,'EPS','EPS');
  insert into classes (school_id, academic_year_id, level_id, series_id, name, room, capacity)
  select S, yr, (select id from levels where school_id=S and name=v.lv), (select id from series where school_id=S and code=v.se), v.nm, v.room, 45
  from (values ('2nde S','Seconde','S','Salle 1'),('2nde L','Seconde','L','Salle 2'),('1ère S1','Première','S1','Salle 3'),
               ('1ère L2','Première','L2','Salle 4'),('Tle S2','Terminale','S2','Labo 1'),('Tle L2','Terminale','L2','Salle 6')) v(nm,lv,se,room);

  -- 3. Enseignants (le premier a un compte)
  insert into teachers (school_id, user_id, matricule, first_name, last_name, gender, specialty, email, phone, hired_on)
  select S, case when v.o = 1 then u_prof end, 'DEMO-LYC-ENS-' || lpad(v.o::text, 3, '0'), v.fn, v.ln, v.g::gender, v.sp,
         lower(translate(v.fn || '.' || v.ln, 'éèëïîôç', 'eeeiioc')) || '@demo.ecoleconnect.test',
         '+221 77 000 ' || (9 + v.o) || ' ' || (19 + v.o), '2020-10-01'
  from (values (1,'Ousmane','Ndiaye','M','Mathématiques'),(2,'Aminata','Sow','F','Français'),(3,'Cheikh','Fall','M','Sciences physiques'),
               (4,'Mariama','Ba','F','SVT'),(5,'Abdoulaye','Sarr','M','Histoire-Géographie'),(6,'Khady','Gueye','F','Anglais'),
               (7,'Serigne','Mbaye','M','Philosophie'),(8,'Rokhaya','Diallo','F','Espagnol'),(9,'Lamine','Faye','M','EPS'),
               (10,'Pape','Seck','M','Mathématiques (Seconde)')) v(o,fn,ln,g,sp);

  -- 4. Matières par classe et coefficients selon la série
  insert into class_subjects (school_id, class_id, subject_id, teacher_id, coefficient)
  select S, cl.id, su.id,
         (select id from teachers where school_id=S and specialty = case
            when v.code='MATH' and length(se.code)=1 then 'Mathématiques (Seconde)'
            else (array['Français','Mathématiques','Sciences physiques','SVT','Histoire-Géographie','Anglais','Philosophie','Espagnol','EPS'])
                 [array_position(array['FR','MATH','PC','SVT','HG','ANG','PHILO','ESP','EPS'], v.code)] end),
         v.coef
  from classes cl join series se on se.id = cl.series_id
  join (values ('S','FR',3),('S','MATH',4),('S','PC',4),('S','SVT',4),('S','HG',2),('S','ANG',2),('S','ESP',2),('S','EPS',1),
               ('L','FR',4),('L','MATH',2),('L','PC',2),('L','SVT',2),('L','HG',3),('L','ANG',3),('L','ESP',3),('L','EPS',1),
               ('S1','FR',3),('S1','MATH',6),('S1','PC',6),('S1','SVT',2),('S1','HG',2),('S1','ANG',2),('S1','PHILO',2),('S1','EPS',1),
               ('S2','FR',3),('S2','MATH',5),('S2','PC',6),('S2','SVT',6),('S2','HG',2),('S2','ANG',2),('S2','PHILO',2),('S2','EPS',1),
               ('L2','FR',5),('L2','MATH',2),('L2','SVT',2),('L2','HG',4),('L2','ANG',4),('L2','PHILO',5),('L2','ESP',3),('L2','EPS',1)) v(se,code,coef)
    on v.se = se.code
  join subjects su on su.school_id = S and su.code = v.code
  where cl.school_id = S;

  -- 5. Élèves (12 par classe) et inscriptions
  for c in select id, name from classes where school_id = S order by name loop
    for i in 1..12 loop
      n := n + 1;
      g := case when random() < 0.5 then 'F' else 'M' end;
      insert into students (school_id, matricule, first_name, last_name, gender, birth_date, birth_place, address)
      values (S, 'DEMO-LYC-' || lpad(n::text, 4, '0'),
        case when g='F' then pf[1+floor(random()*15)::int] else pm[1+floor(random()*15)::int] end, noms[1+floor(random()*24)::int], g::gender,
        make_date(case when c.name like '2nde%' then 2010 when c.name like '1ère%' then 2009 else 2008 end, 1+floor(random()*12)::int, 1+floor(random()*28)::int),
        (array['Dakar','Pikine','Guédiawaye','Rufisque','Thiès','Saint-Louis','Kaolack','Ziguinchor'])[1+floor(random()*8)::int],
        (array['Médina','Plateau','Grand Yoff','Parcelles Assainies','Liberté 6','HLM','Ouakam','Sicap'])[1+floor(random()*8)::int] || ', Dakar')
      returning id into st;
      insert into enrollments (school_id, student_id, class_id, academic_year_id, kind)
      values (S, st, c.id, yr, case when c.name like '2nde%' then 'inscription' else 'reinscription' end);
    end loop;
  end loop;

  -- 6. Équipe, famille Diop (Awa en Tle S2, Moussa en 2nde S)
  insert into memberships (school_id, user_id, role, staff_title) values (S, u_admin, 'admin', 'Proviseur'), (S, u_sec, 'admin', 'Secrétariat'),
    (S, u_prof, 'teacher', null), (S, u_eleve, 'student', null), (S, u_parent, 'parent', null);
  select id into tle from classes where school_id=S and name='Tle S2';
  select id into sec2 from classes where school_id=S and name='2nde S';
  select student_id into awa from enrollments where class_id=tle order by student_id limit 1;
  select student_id into moussa from enrollments where class_id=sec2 order by student_id limit 1;
  update students set first_name='Awa', last_name='Diop', gender='F', user_id=u_eleve, email='eleve.awa@demo.ecoleconnect.test' where id=awa;
  update students set first_name='Moussa', last_name='Diop', gender='M' where id=moussa;
  insert into parents (school_id, user_id, first_name, last_name, phone, email, profession, civility)
  values (S, u_parent, 'Mamadou', 'Diop', '+221 77 000 99 99', 'parent.diop@demo.ecoleconnect.test', 'Commerçant', 'M') returning id into par;
  insert into student_parents (student_id, parent_id, relationship) values (awa, par, 'père'), (moussa, par, 'père');
  -- Awa est déléguée de sa classe : elle peut saisir les devoirs donnés par les enseignants
  insert into class_delegates (class_id, student_id, school_id, title) values (tle, awa, S, 'Délégué');

  -- 7. Emplois du temps, évaluations et notes, absences
  for c in select id, name from classes where school_id = S loop
    pool := '{}'; pool_t := '{}';
    for k in 0..2 loop
      for x in select subject_id, teacher_id, coefficient from class_subjects where class_id = c.id order by subject_id loop
        if k < least(3, ceil(x.coefficient / 2.0)) then pool := pool || x.subject_id; pool_t := pool_t || x.teacher_id; end if;
      end loop;
    end loop;
    idx := 0;
    for d in 1..5 loop
      for k in 1..3 loop
        continue when d = 3 and k = 3;
        insert into timetable_slots (school_id, class_id, subject_id, teacher_id, weekday, starts, ends, room)
        values (S, c.id, pool[1 + idx % array_length(pool,1)], pool_t[1 + idx % array_length(pool,1)], d, creneaux[k][1]::time, creneaux[k][2]::time, (10 + (idx + 1) % 12)::text);
        idx := idx + 1;
      end loop;
    end loop;

    for x in select subject_id, teacher_id from class_subjects where class_id = c.id loop
      for k in 0..(1 + floor(random()*2)::int) loop
        insert into evaluations (school_id, class_id, subject_id, teacher_id, title, eval_date, period, out_of, coefficient, published)
        values (S, c.id, x.subject_id, x.teacher_id, titres[1 + k % 5], current_date - 60 + k*20 + floor(random()*8)::int, 1, 20, case when k=1 then 2 else 1 end, true)
        returning id into ev;
        insert into grades (evaluation_id, student_id, school_id, value, status)
        select ev, en.student_id, S,
               case when r < 0.04 then null else round(greatest(0, least(20, 11 + case when en.student_id = awa then 3.5 else lv end + (random()-0.5)*8)) * 2) / 2 end,
               case when r < 0.04 then 'absent' else 'note' end
        from (select student_id, random() r, (hashtext(student_id::text) % 70) / 20.0 lv from enrollments where class_id = c.id) en;
      end loop;
    end loop;

    for e in select student_id from enrollments where class_id = c.id and student_id <> awa loop
      if random() < 0.25 then
        insert into attendance (school_id, student_id, class_id, kind, day, starts, ends, justified, recorded_by)
        values (S, e.student_id, c.id, 'absence', current_date - ceil(random()*40)::int, '08:00', '12:00', random() < 0.6, u_admin) on conflict do nothing;
      end if;
      if random() < 0.2 then
        insert into attendance (school_id, student_id, class_id, kind, day, starts, minutes, justified, recorded_by)
        values (S, e.student_id, c.id, 'retard', current_date - ceil(random()*40)::int, '08:00', 5 + floor(random()*20)::int, false, u_admin) on conflict do nothing;
      end if;
    end loop;
  end loop;
  insert into attendance (school_id, student_id, class_id, kind, day, starts, ends, minutes, justified, reason, recorded_by) values
    (S, awa, tle, 'absence', current_date - 3, '08:00', '10:00', null, false, null, u_admin),
    (S, awa, tle, 'absence', current_date - 17, '15:00', '17:00', null, true, 'Rendez-vous médical (certificat remis)', u_admin),
    (S, awa, tle, 'retard', current_date - 8, '08:00', null, 10, false, null, u_admin);

  -- 8. Enseignement à distance (cours de M. Ndiaye en Tle S2)
  select id into math from subjects where school_id=S and code='MATH';
  select id into t_math from teachers where school_id=S and user_id=u_prof;
  insert into online_sessions (school_id, class_id, subject_id, teacher_id, created_by, title, starts_at, duration_min, meeting_url, notes) values
    (S, tle, math, t_math, u_prof, 'Révisions : suites numériques', now() - interval '10 minutes', 60, 'https://meet.jit.si/EcoleConnect-DEMOLYC-demolive', 'Préparez les exercices 12 à 15.'),
    (S, tle, math, t_math, u_prof, 'Chapitre 4 : fonctions logarithmes', now() + interval '26 hours', 90, 'https://meet.jit.si/EcoleConnect-DEMOLYC-demodemain', null);
  insert into online_sessions (school_id, class_id, subject_id, teacher_id, created_by, title, starts_at, duration_min, meeting_url)
  values (S, tle, math, t_math, u_prof, 'Correction du devoir surveillé', now() - interval '50 hours', 60, 'https://meet.jit.si/EcoleConnect-DEMOLYC-demopasse') returning id into sess;
  insert into session_joins (session_id, student_id, school_id, joined_at)
  select sess, student_id, S, now() - interval '50 hours' + interval '3 minutes'
  from enrollments where class_id = tle and (student_id = awa or student_id in (select student_id from enrollments where class_id = tle order by student_id limit 9));
  insert into assignments (school_id, class_id, subject_id, teacher_id, created_by, kind, title, body, due_at, link_url) values
    (S, tle, math, t_math, u_prof, 'devoir', 'Exercices sur les suites (série 3)', 'Faites les exercices 1 à 5. Rédigez proprement chaque étape.', now() + interval '3 days', null),
    (S, tle, math, t_math, u_prof, 'ressource', 'Fiche de cours : limites et continuité', 'Fiche de synthèse à relire avant le prochain cours.', null, 'https://fr.wikipedia.org/wiki/Limite_(math%C3%A9matiques)');
  insert into assignments (school_id, class_id, subject_id, teacher_id, created_by, kind, title, body, due_at)
  values (S, tle, math, t_math, u_prof, 'devoir', 'Problème : étude de fonction', 'Étudiez la fonction f(x) = x·ln(x) sur ]0 ; +∞[.', now() - interval '1 day') returning id into w2;
  insert into submissions (assignment_id, school_id, student_id, body, feedback, submitted_at)
  values (w2, S, awa, 'f''(x) = ln(x) + 1, qui s''annule en x = 1/e. La fonction est décroissante puis croissante, minimum -1/e.',
          'Très bien, la rédaction est claire. Pensez à donner les limites aux bornes.', now() - interval '30 hours');

  -- 9. Informations et agenda
  insert into announcements (school_id, title, audience, class_id, created_by, published_at, body) values
    (S, 'Réunion parents-professeurs du premier semestre', 'familles', null, u_admin, now(), 'Les parents sont invités à rencontrer l''équipe pédagogique le samedi de 9h à 13h. Merci de vous présenter au secrétariat à votre arrivée.'),
    (S, 'Congés de fin d''année', 'tous', null, u_admin, now() - interval '2 days', 'Les cours s''arrêtent le mercredi 23 décembre après les cours et reprennent le lundi 4 janvier.'),
    (S, 'Bac blanc : convocations', 'familles', tle, u_admin, now() - interval '5 days', 'Le bac blanc des classes de Terminale aura lieu en janvier. Les convocations seront remises en classe.');
  insert into school_events (school_id, title, description, class_id, starts_at, ends_at, location, created_by) values
    (S, 'Conseil de classe · Terminales', null, null, (current_date + 6) + time '15:00', (current_date + 6) + time '18:00', 'Salle des professeurs', u_admin),
    (S, 'Réunion parents-professeurs', null, null, (current_date + 9) + time '09:00', (current_date + 9) + time '13:00', 'Cour principale', u_admin),
    (S, 'Journée culturelle', 'Spectacles, exposés et stands préparés par les élèves.', null, (current_date + 12) + time '09:00', null, 'Préau', u_admin),
    (S, 'Bac blanc', null, tle, (current_date + 32) + time '08:00', (current_date + 36) + time '12:00', null, u_admin);

  -- Un devoir saisi par la déléguée pour le compte d'un enseignant
  insert into assignments (school_id, class_id, subject_id, teacher_id, kind, title, body, due_at, created_by, delegate_id)
  select S, tle, cs.subject_id, cs.teacher_id, 'devoir', 'Exercices 3 et 4 page 112',
         'Donnés en classe ce matin. À faire sur copie double pour le prochain cours.', (current_date + 3) + time '08:00', u_eleve, awa
  from class_subjects cs join subjects su on su.id = cs.subject_id
  where cs.class_id = tle and cs.teacher_id is not null and su.name not ilike 'math%' order by su.name limit 1;

  -- Le journal de démo commence propre
  delete from audit_logs where school_id = S;
  return S;
end $$;

revoke all on function public.demo_user(text, text, text) from public, anon, authenticated;
revoke all on function public.reset_demo_school() from public, anon, authenticated;
