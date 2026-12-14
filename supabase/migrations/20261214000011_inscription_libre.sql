-- =====================================================================
-- Inscription en libre-service : un chef d'établissement crée lui-même
-- son espace d'essai, une fois son adresse e-mail confirmée.
-- Les informations de l'école viennent de son inscription (user_metadata.pending_school).
-- =====================================================================

alter table public.schools add column if not exists self_signup boolean not null default false;

create or replace function public.create_trial_school()
returns uuid language plpgsql security definer set search_path = public as $$
declare
  u auth.users%rowtype; p jsonb; S uuid; v_code text; base text; i int := 0;
  v_name text; v_type text; v_plan uuid; days int; y int;
begin
  select * into u from auth.users where id = auth.uid();
  if u.id is null then raise exception 'Connexion requise'; end if;
  if u.email_confirmed_at is null then raise exception 'Confirmez d''abord votre adresse e-mail'; end if;
  if u.email like '%@demo.ecoleconnect.test' then raise exception 'Action désactivée dans la démonstration'; end if;
  -- Une seule école d'essai par compte : si elle existe déjà, on la renvoie
  select m.school_id into S from memberships m join schools s on s.id = m.school_id
   where m.user_id = u.id and m.role = 'admin' and s.self_signup limit 1;
  if S is not null then return S; end if;

  p := u.raw_user_meta_data -> 'pending_school';
  if p is null then raise exception 'Aucune inscription en attente pour ce compte'; end if;
  v_name := left(trim(p ->> 'name'), 120);
  if v_name is null or length(v_name) < 2 then raise exception 'Nom de l''établissement manquant'; end if;
  v_type := coalesce(nullif(p ->> 'type', ''), 'lycee');
  if v_type not in ('college','lycee','superieur','formation_pro','autre') then v_type := 'autre'; end if;
  select id into v_plan from plans where code = coalesce(nullif(p ->> 'plan', ''), 'petit') and active limit 1;
  select coalesce(trial_days, 30) into days from platform_settings limit 1;

  -- Code lisible et unique, tiré du nom (ex. « Lycée Blaise Diagne » → LYCEE-BLAISE-DIA)
  base := left(regexp_replace(upper(translate(v_name, 'àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ', 'aaaeeeeiioouuucAAAEEEEIIOOUUUC')), '[^A-Z0-9]+', '-', 'g'), 16);
  base := trim(both '-' from base);
  if length(base) < 2 then base := 'ECOLE'; end if;
  v_code := base;
  while exists (select 1 from schools where code = v_code) loop
    i := i + 1; v_code := left(base, 16) || '-' || i;
  end loop;

  insert into schools (name, code, city, phone, email, school_type, plan_id, status, trial_ends_on, self_signup)
  values (v_name, v_code, coalesce(nullif(left(trim(p ->> 'city'), 80), ''), 'Dakar'), left(p ->> 'phone', 30), u.email,
          v_type, v_plan, 'essai', current_date + coalesce(days, 30), true)
  returning id into S;
  y := case when extract(month from current_date) >= 8 then extract(year from current_date)::int else extract(year from current_date)::int - 1 end;
  insert into academic_years (school_id, label, starts_on, ends_on, is_current)
  values (S, y || '-' || (y + 1), make_date(y, 10, 1), make_date(y + 1, 7, 31), true);
  insert into memberships (school_id, user_id, role, staff_title)
  values (S, u.id, 'admin', coalesce(nullif(left(p ->> 'title', 60), ''), 'Direction'));
  -- Visible par l'équipe ÉcoleConnect (Super Admin), déjà convertie
  insert into leads (kind, school_name, contact_name, contact_role, phone, email, school_type, city, plan_code, message, status, school_id)
  values ('inscription', v_name, coalesce(u.raw_user_meta_data ->> 'full_name', u.email), p ->> 'title', coalesce(p ->> 'phone', '—'), u.email,
          v_type, p ->> 'city', p ->> 'plan', 'Inscription en libre-service (essai créé automatiquement).', 'convertie', S);
  update auth.users set raw_user_meta_data = raw_user_meta_data - 'pending_school' where id = u.id;
  return S;
end $$;


revoke all on function public.create_trial_school() from public, anon;
grant execute on function public.create_trial_school() to authenticated;
