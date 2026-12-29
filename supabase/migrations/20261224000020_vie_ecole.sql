-- =====================================================================
-- « Vie de l'école » : chaque établissement a ses propres rubriques (événements, délégués, clubs, sorties,
-- parrainage…), qu'il choisit, renomme, masque ou ajoute, et y publie son contenu.
-- Les élèves s'inscrivent ; les délégués de classe proposent des idées, que l'établissement accepte ou non.
-- Tests : web/scripts/test-vie-ecole.mjs
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Rubriques de chaque établissement
--    evenements, delegues, affichage : une seule de chaque, reliée aux données existantes
--    activites : fiches avec inscription ; sortie : inscription par un parent (sauf après le bac) ;
--    parrainage : l'élève propose ou demande de l'aide, l'établissement forme les binômes
-- ---------------------------------------------------------------------
create table public.life_sections (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  slug text not null check (slug ~ '^[a-z0-9-]{2,60}$'),
  kind text not null default 'activites' check (kind in ('evenements','delegues','affichage','activites','sortie','parrainage')),
  title text not null check (length(trim(title)) between 3 and 60),
  intro text check (length(intro) <= 300),
  icon text not null default 'etoile' check (icon ~ '^[a-z]{2,20}$'),
  position int not null default 100,
  visible boolean not null default true,
  -- Qui voit la rubrique, en plus de l'administration
  audience public.app_role[] not null default '{student,parent,teacher}'
    check (audience <@ '{student,parent,teacher}'::public.app_role[] and cardinality(audience) > 0),
  created_at timestamptz not null default now(),
  unique (school_id, slug)
);
create unique index life_sections_uniques on public.life_sections(school_id, kind) where kind in ('evenements','delegues','affichage');

-- Modèle de départ, selon le type d'établissement ; chacun le modifie ensuite librement
create function public.life_template(p_type text)
returns table (slug text, kind text, icon text, pos int, title text, intro text)
language sql immutable set search_path = '' as $$
  select v.* from (select p_type in ('superieur','formation_pro') as sup) t cross join lateral (values
    ('evenements', 'evenements', 'calendrier', 10, 'Événements', 'Fêtes, conférences, tournois : les prochains rendez-vous de l''établissement.'),
    ('delegues', 'delegues', 'delegues', 20, 'Délégués de classe', 'Ils parlent au nom de la classe et proposent des idées pour l''établissement.'),
    ('clubs', 'activites', 'clubs', 30, 'Clubs et activités', 'Sport, théâtre, musique, lecture : rejoignez un groupe.'),
    ('sorties', 'sortie', 'voyage', 40, case when sup then 'Voyages d''études' else 'Sorties et voyages' end, 'Découvrir et apprendre en dehors des salles de cours.'),
    ('parrainage', 'parrainage', 'parrainage', 50, 'Parrainage', 'Un ancien accompagne un nouveau : proposez votre aide ou demandez un parrain.'),
    ('environnement', 'activites', 'nature', 60, 'Ambassadeurs de l''environnement', 'Propreté, arbres, économies d''eau : des actions pour un établissement plus vert.'),
    ('metiers', 'activites', 'metiers', 70, case when sup then 'Des études à l''entreprise' else 'Découverte des métiers' end, 'Visites, rencontres avec des professionnels et ateliers.'),
    ('concours', 'activites', 'concours', 80, case when sup then 'Prix de l''entrepreneuriat' else 'Concours et prix' end, 'Présentez votre projet et faites-vous remarquer.'),
    ('affichage', 'affichage', 'affichage', 90, 'Tableau d''affichage', 'Les annonces publiées par l''établissement.')
  ) as v(slug, kind, icon, pos, title, intro)
$$;

create function public.default_life_sections() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into life_sections (school_id, slug, kind, icon, position, title, intro)
    select new.id, t.slug, t.kind, t.icon, t.pos, t.title, t.intro from life_template(new.school_type) t;
  else
    -- Type corrigé plus tard : seuls les noms jamais modifiés par l'école suivent
    update life_sections s set title = n.title from life_template(old.school_type) o join life_template(new.school_type) n using (slug)
    where s.school_id = new.id and s.slug = o.slug and s.title = o.title and n.title <> o.title;
  end if;
  return new;
end $$;
create trigger default_life_sections after insert or update of school_type on public.schools
  for each row execute function public.default_life_sections();

insert into public.life_sections (school_id, slug, kind, icon, position, title, intro)
select s.id, t.slug, t.kind, t.icon, t.pos, t.title, t.intro from public.schools s cross join lateral public.life_template(s.school_type) t;

-- ---------------------------------------------------------------------
-- 2. Fiches (clubs, sorties…) et idées des délégués
-- ---------------------------------------------------------------------
create table public.life_activities (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  section_id uuid not null references public.life_sections(id),
  class_id uuid references public.classes(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 150),
  description text check (length(description) <= 3000),
  contact text check (length(contact) <= 120),
  schedule text check (length(schedule) <= 120),
  location text check (length(location) <= 120),
  starts_at timestamptz,
  signup_until date,
  capacity int check (capacity between 1 and 5000),
  status text not null default 'publiee' check (status in ('proposee','publiee','refusee')),
  proposed_by uuid references public.students(id) on delete set null,
  reply text check (length(reply) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.life_activities(school_id, section_id, status);
create index on public.life_activities(proposed_by);

-- Les événements de l'agenda peuvent désormais recevoir des inscriptions
alter table public.school_events add column signup_open boolean not null default false,
  add column signup_until date, add column capacity int check (capacity between 1 and 5000);

create table public.life_signups (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  activity_id uuid references public.life_activities(id) on delete cascade,
  event_id uuid references public.school_events(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  role text not null default 'participant' check (role in ('participant','parrain','filleul')),
  mentor_id uuid references public.students(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(activity_id, event_id) = 1),
  check (mentor_id is null or role = 'filleul'),
  unique (activity_id, student_id),
  unique (event_id, student_id)
);
create index on public.life_signups(school_id);
create index on public.life_signups(student_id);

-- Tout reste dans le même établissement, quel que soit l'appelant
create function public.check_life() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.school_id <> old.school_id then raise exception 'Établissement incohérent'; end if;
  if tg_table_name = 'life_activities' then
    if (select school_id from life_sections where id = new.section_id) is distinct from new.school_id
       or (select kind from life_sections where id = new.section_id) in ('delegues','affichage') then raise exception 'Rubrique inconnue'; end if;
    if new.class_id is not null and (select school_id from classes where id = new.class_id) is distinct from new.school_id then
      raise exception 'Classe d''un autre établissement'; end if;
    if new.proposed_by is not null and (select school_id from students where id = new.proposed_by) is distinct from new.school_id then
      raise exception 'Élève d''un autre établissement'; end if;
    if tg_op = 'INSERT' and new.status = 'proposee'
       and (select count(*) from life_activities where proposed_by = new.proposed_by and status = 'proposee') >= 10 then
      raise exception 'Vous avez déjà 10 idées en attente de réponse'; end if;
  else
    if (select school_id from students where id = new.student_id) is distinct from new.school_id
       or coalesce((select school_id from life_activities where id = new.activity_id),
                   (select school_id from school_events where id = new.event_id)) is distinct from new.school_id then
      raise exception 'Établissement incohérent'; end if;
    if new.mentor_id is not null and not exists (select 1 from life_signups x
        where x.activity_id = new.activity_id and x.student_id = new.mentor_id and x.role = 'parrain') then
      raise exception 'Ce parrain n''est pas inscrit'; end if;
  end if;
  return new;
end $$;
create trigger check_life before insert or update on public.life_activities for each row execute function public.check_life();
create trigger check_life before insert or update on public.life_signups for each row execute function public.check_life();

-- Un parrain qui part ou change de rôle libère ses filleuls
create function public.free_mentees() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'parrain' and (tg_op = 'DELETE' or new.role <> 'parrain') then
    update life_signups set mentor_id = null where activity_id = old.activity_id and mentor_id = old.student_id;
  end if;
  return null;
end $$;
create trigger free_mentees after update of role or delete on public.life_signups for each row execute function public.free_mentees();

create trigger audit after insert or update or delete on public.life_sections for each row execute function public.audit_trigger();
create trigger audit after insert or update or delete on public.life_activities for each row execute function public.audit_trigger();

-- ---------------------------------------------------------------------
-- 3. Droits de lecture et d'écriture
-- ---------------------------------------------------------------------
alter table public.life_sections enable row level security;
alter table public.life_activities enable row level security;
alter table public.life_signups enable row level security;
revoke all on public.life_sections, public.life_activities, public.life_signups from anon;

create policy sections_read on public.life_sections for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id) or (visible and public.has_role(school_id, audience)));
create policy sections_insert on public.life_sections for insert to authenticated
  with check (public.is_school_admin(school_id) and kind in ('activites','sortie','parrainage'));
create policy sections_update on public.life_sections for update to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
create policy sections_remove on public.life_sections for delete to authenticated
  using (public.is_school_admin(school_id) and kind in ('activites','sortie','parrainage'));
-- Le genre d'une rubrique et son adresse ne changent plus après sa création
revoke update on public.life_sections from authenticated;
grant update (title, intro, icon, position, visible, audience) on public.life_sections to authenticated;

create policy activities_read on public.life_activities for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id)
  or proposed_by in (select public.my_family_student_ids())
  or (status = 'publiee' and public.is_member(school_id)
      and section_id in (select s.id from public.life_sections s where s.visible)
      and (class_id is null or class_id in (select public.my_family_class_ids()) or class_id in (select public.my_teaching_class_ids())))
);
create policy activities_admin on public.life_activities for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));
-- Un délégué propose ; seul l'établissement publie
create policy activities_propose on public.life_activities for insert to authenticated with check (
  status = 'proposee' and reply is null and created_by = auth.uid()
  and proposed_by in (select public.my_student_ids())
  and exists (select 1 from public.class_delegates d where d.student_id = proposed_by and d.school_id = life_activities.school_id)
  and section_id in (select s.id from public.life_sections s where s.visible)
  and (class_id is null or class_id in (select public.my_delegate_class_ids()))
);
create policy activities_withdraw on public.life_activities for delete to authenticated
  using (status = 'proposee' and proposed_by in (select public.my_student_ids()));

-- Les noms des inscrits ne sont lus que par l'établissement ; chaque famille voit ses propres inscriptions
create policy signups_read on public.life_signups for select to authenticated using (
  public.is_school_admin(school_id) or public.has_support_access(school_id) or student_id in (select public.my_family_student_ids()));
create policy signups_admin on public.life_signups for all to authenticated
  using (public.is_school_admin(school_id)) with check (public.is_school_admin(school_id));

-- ---------------------------------------------------------------------
-- 3 bis. Photos et documents d'une fiche ou d'un événement (fichiers privés, 10 Mo au plus)
-- ---------------------------------------------------------------------
create table public.life_files (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  activity_id uuid references public.life_activities(id) on delete cascade,
  event_id uuid references public.school_events(id) on delete cascade,
  path text not null unique check (length(path) <= 200),
  name text not null check (length(trim(name)) between 1 and 150),
  mime text not null check (mime in ('image/jpeg','image/png','image/webp','application/pdf')),
  size int not null check (size between 1 and 10485760),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(activity_id, event_id) = 1),
  check (split_part(path, '/', 1) = school_id::text)
);
create index on public.life_files(activity_id);
create index on public.life_files(event_id);
create index on public.life_files(school_id);

create function public.check_life_file() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if coalesce((select school_id from life_activities where id = new.activity_id),
              (select school_id from school_events where id = new.event_id)) is distinct from new.school_id then
    raise exception 'Établissement incohérent'; end if;
  if (select count(*) from life_files where activity_id is not distinct from new.activity_id and event_id is not distinct from new.event_id) >= 20 then
    raise exception '20 fichiers au plus par fiche'; end if;
  return new;
end $$;
create trigger check_life_file before insert on public.life_files for each row execute function public.check_life_file();

-- Les comptes de démonstration ont un mot de passe connu : ils n'envoient aucun fichier
create function public.can_send_life_files(p_school text) returns boolean
language sql stable security definer set search_path = public as $$
  select not public.is_demo_account() and exists (select 1 from schools s where s.id::text = p_school and public.is_school_admin(s.id))
$$;

alter table public.life_files enable row level security;
revoke all on public.life_files from anon;
revoke update on public.life_files from authenticated;
-- Un fichier se lit exactement quand sa fiche se lit (les règles des deux tables s'appliquent ici)
create policy files_read on public.life_files for select to authenticated using (
  activity_id in (select a.id from public.life_activities a) or event_id in (select e.id from public.school_events e));
create policy files_add on public.life_files for insert to authenticated with check (public.can_send_life_files(school_id::text));
create policy files_remove on public.life_files for delete to authenticated using (public.is_school_admin(school_id));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vie-ecole', 'vie-ecole', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']);
create policy vie_ecole_read on storage.objects for select to authenticated using (
  bucket_id = 'vie-ecole' and (exists (select 1 from public.life_files f where f.path = objects.name) or public.can_send_life_files(split_part(name, '/', 1))));
create policy vie_ecole_add on storage.objects for insert to authenticated with check (
  bucket_id = 'vie-ecole' and public.can_send_life_files(split_part(name, '/', 1)));
create policy vie_ecole_remove on storage.objects for delete to authenticated using (
  bucket_id = 'vie-ecole' and public.can_send_life_files(split_part(name, '/', 1)));

-- ---------------------------------------------------------------------
-- 4. Actions
-- ---------------------------------------------------------------------
-- Inscrire (ou désinscrire) un élève : par lui-même ou par son parent
create function public.set_participation(p_activity uuid, p_event uuid, p_student uuid, p_join boolean, p_role text default 'participant')
returns void language plpgsql security definer set search_path = public as $$
declare v_school uuid; v_class uuid; v_cap int; v_until date; v_kind text; v_n int; v_role text := 'participant'; v_past boolean := false;
begin
  if num_nonnulls(p_activity, p_event) <> 1 then raise exception 'Demande incomplète'; end if;
  if p_student is null or p_student not in (select public.my_family_student_ids()) then raise exception 'Action non autorisée'; end if;
  -- Verrou : deux inscriptions simultanées ne dépassent pas le nombre de places
  if p_activity is not null then
    select a.school_id, a.class_id, a.capacity, a.signup_until, s.kind, coalesce(a.starts_at < now(), false)
      into v_school, v_class, v_cap, v_until, v_kind, v_past
    from life_activities a join life_sections s on s.id = a.section_id
    where a.id = p_activity and a.status = 'publiee' and s.visible and public.has_role(a.school_id, s.audience) and s.kind <> 'evenements' for update of a;
  else
    select e.school_id, e.class_id, e.capacity, e.signup_until, 'evenements', e.starts_at < now()
      into v_school, v_class, v_cap, v_until, v_kind, v_past
    from school_events e where e.id = p_event and e.signup_open for update;
  end if;
  if v_school is null or not exists (select 1 from students where id = p_student and school_id = v_school and status = 'actif') then
    raise exception 'Inscription impossible : cette activité n''est plus ouverte'; end if;
  if v_kind = 'sortie' and p_student in (select public.my_student_ids())
     and (select school_type from schools where id = v_school) not in ('superieur','formation_pro') then
    raise exception 'Pour une sortie, c''est un parent qui inscrit l''élève depuis son espace'; end if;
  if v_past and v_kind <> 'activites' and v_kind <> 'parrainage' then raise exception 'La date est passée'; end if;

  if not p_join then
    delete from life_signups where student_id = p_student and activity_id is not distinct from p_activity and event_id is not distinct from p_event;
    return;
  end if;
  if v_class is not null and not exists (select 1 from enrollments where student_id = p_student and class_id = v_class and status = 'actif') then
    raise exception 'Réservé à une autre classe'; end if;
  if v_until is not null and v_until < current_date then raise exception 'Les inscriptions sont terminées'; end if;
  if v_kind = 'parrainage' then
    if p_role is null or p_role not in ('parrain','filleul') then raise exception 'Choisissez : aider ou être aidé'; end if;
    v_role := p_role;
  end if;
  select count(*) into v_n from life_signups where student_id <> p_student
    and activity_id is not distinct from p_activity and event_id is not distinct from p_event;
  if v_cap is not null and v_n >= v_cap then raise exception 'Complet : il n''y a plus de place'; end if;
  if p_activity is not null then
    insert into life_signups (school_id, activity_id, student_id, role, created_by) values (v_school, p_activity, p_student, v_role, auth.uid())
    on conflict (activity_id, student_id) do update set role = excluded.role, mentor_id = case when excluded.role = 'filleul' then life_signups.mentor_id end;
  else
    insert into life_signups (school_id, event_id, student_id, created_by) values (v_school, p_event, p_student, auth.uid())
    on conflict (event_id, student_id) do nothing;
  end if;
end $$;

-- Nombre d'inscrits (sans aucun nom)
create function public.life_counts(p_school uuid) returns table (target uuid, n int)
language sql stable security definer set search_path = public as $$
  select coalesce(activity_id, event_id), count(*)::int from life_signups
  where school_id = p_school and (public.is_member(p_school) or public.has_support_access(p_school)) group by 1
$$;

-- Binômes de parrainage : chacun voit seulement son parrain ou ses filleuls
create function public.my_pairs() returns table (activity_id uuid, student_id uuid, side text, partner text, partner_class text)
language sql stable security definer set search_path = public as $$
  with p as (
    select s.activity_id, s.student_id as me, 'parrain'::text as side, s.mentor_id as other from life_signups s where s.mentor_id is not null
    union all
    select s.activity_id, s.mentor_id, 'filleul', s.student_id from life_signups s where s.mentor_id is not null)
  select p.activity_id, p.me, p.side, o.first_name || ' ' || upper(o.last_name),
    (select c.name from enrollments e join classes c on c.id = e.class_id join academic_years y on y.id = c.academic_year_id and y.is_current
      where e.student_id = o.id and e.status = 'actif' limit 1)
  from p join students o on o.id = p.other where p.me in (select public.my_family_student_ids())
$$;

-- Délégués des classes que la personne a le droit de voir (année en cours)
create function public.delegates_directory(p_school uuid)
returns table (class_id uuid, class_name text, student_id uuid, student_name text, title text)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, s.id, s.first_name || ' ' || upper(s.last_name), d.title
  from class_delegates d join classes c on c.id = d.class_id join academic_years y on y.id = c.academic_year_id and y.is_current
  join students s on s.id = d.student_id and s.status = 'actif'
  where d.school_id = p_school and (public.is_school_admin(p_school) or public.has_support_access(p_school)
    or (public.is_member(p_school) and (c.id in (select public.my_family_class_ids()) or c.id in (select public.my_teaching_class_ids()))))
  order by c.name, d.title, s.last_name
$$;

-- Réponse de l'établissement à une idée. Un événement accepté entre dans l'agenda, inscriptions ouvertes.
create function public.decide_idea(p_id uuid, p_accept boolean, p_reply text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a life_activities;
begin
  select * into a from life_activities where id = p_id for update;
  if a.id is null or not public.is_school_admin(a.school_id) then raise exception 'Action non autorisée'; end if;
  if a.status <> 'proposee' then raise exception 'Une réponse a déjà été donnée'; end if;
  if p_accept and (select kind from life_sections where id = a.section_id) = 'evenements' then
    if a.starts_at is null or a.starts_at < now() then raise exception 'La date proposée est passée ou absente'; end if;
    insert into school_events (school_id, class_id, title, description, starts_at, location, signup_open, created_by)
    values (a.school_id, a.class_id, a.title, left(a.description, 2000), a.starts_at, a.location, true, auth.uid());
  end if;
  update life_activities set status = case when p_accept then 'publiee' else 'refusee' end, reply = nullif(trim(p_reply), '') where id = p_id;
end $$;

-- ---------------------------------------------------------------------
-- 5. Démonstration : contenu fictif, remis à zéro chaque nuit avec le reste
-- ---------------------------------------------------------------------
create function public.demo_vie_ecole(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
declare u uuid; del uuid; act uuid;
begin
  if not exists (select 1 from schools where id = p_school and code like 'DEMO%') or exists (select 1 from life_activities where school_id = p_school) then return; end if;
  select user_id into u from memberships where school_id = p_school and role = 'admin' order by staff_title limit 1;
  insert into life_activities (school_id, section_id, title, description, contact, schedule, location, capacity, starts_at, signup_until, created_by)
  select p_school, s.id, v.title, v.descr, v.contact, v.sched, v.loc, v.cap, v.st, v.unt, u
  from (values
    ('clubs','Club de théâtre','Improvisation, jeux de voix et préparation du spectacle de fin d''année.','Surveillant général','Mercredi, 15 h à 17 h','Salle polyvalente',25,null::timestamptz,null::date),
    ('clubs','Tournoi de football inter-classes','Chaque classe présente une équipe. Matchs le samedi matin.','Professeur d''EPS','Samedi, 9 h à 12 h','Terrain de sport',null,null,null),
    ('clubs','Club de lecture','Un livre par mois, choisi ensemble, et une discussion.','Bibliothèque','Vendredi, 16 h','Bibliothèque',20,null,null),
    ('sorties','Visite de l''île de Gorée','Journée de découverte avec les professeurs d''histoire. Prévoir un pique-nique.','Professeurs d''histoire','Départ à 8 h','Embarcadère de Dakar',45,date_trunc('day', now()) + interval '30 days 8 hours',current_date + 20),
    ('parrainage','Parrainage des nouveaux','Les élèves de Première et de Terminale accompagnent les nouveaux pendant l''année.','Surveillant général',null,null,null,null,null),
    ('environnement','Un arbre par classe','Chaque classe plante un arbre dans la cour et s''en occupe toute l''année.','Professeur de SVT','Jeudi, 16 h','Cour principale',null,null,null),
    ('metiers','Rencontre avec des ingénieurs','Présentation de leur métier, de leurs études, puis questions des élèves.','Censeur',null,'Salle polyvalente',60,date_trunc('day', now()) + interval '18 days 15 hours',null),
    ('concours','Concours d''éloquence','Un discours de trois minutes sur un sujet au choix, devant un jury de professeurs.','Professeurs de français',null,'Salle polyvalente',30,date_trunc('day', now()) + interval '25 days 15 hours',current_date + 18)
  ) as v(slug, title, descr, contact, sched, loc, cap, st, unt) join life_sections s on s.school_id = p_school and s.slug = v.slug;
  update school_events set signup_open = true where school_id = p_school and title = 'Journée culturelle';
  select student_id into del from class_delegates where school_id = p_school limit 1;
  if del is not null then
    insert into life_activities (school_id, section_id, title, description, starts_at, location, status, proposed_by)
    select p_school, id, 'Journée du bien-être', 'Une demi-journée avec du sport, des jeux et des conseils pour gérer le stress des examens.', date_trunc('day', now()) + interval '28 days 9 hours', 'Cour principale', 'proposee', del
    from life_sections where school_id = p_school and kind = 'evenements';
  end if;
  select id into act from life_activities where school_id = p_school and title = 'Tournoi de football inter-classes';
  insert into life_signups (school_id, activity_id, student_id)
  select p_school, act, id from students where school_id = p_school and status = 'actif' and user_id is null order by id limit 9;
end $$;

alter function public.demo_modules(uuid) rename to demo_modules_base;
create function public.demo_modules(p_school uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.demo_modules_base(p_school);
  perform public.demo_vie_ecole(p_school);
end $$;
select public.demo_vie_ecole(id) from public.schools where code = 'DEMO-LYC';

-- ---------------------------------------------------------------------
-- 6. Droits d'exécution
-- ---------------------------------------------------------------------
revoke all on function public.life_template(text), public.default_life_sections(), public.check_life(), public.free_mentees(), public.check_life_file(), public.demo_vie_ecole(uuid),
  public.demo_modules(uuid), public.demo_modules_base(uuid) from public, anon, authenticated;
grant execute on function public.demo_modules(uuid), public.demo_vie_ecole(uuid) to service_role;
revoke all on function public.set_participation(uuid, uuid, uuid, boolean, text), public.life_counts(uuid), public.my_pairs(),
  public.delegates_directory(uuid), public.decide_idea(uuid, boolean, text), public.can_send_life_files(text) from public, anon;
grant execute on function public.set_participation(uuid, uuid, uuid, boolean, text), public.life_counts(uuid), public.my_pairs(),
  public.delegates_directory(uuid), public.decide_idea(uuid, boolean, text), public.can_send_life_files(text) to authenticated;
