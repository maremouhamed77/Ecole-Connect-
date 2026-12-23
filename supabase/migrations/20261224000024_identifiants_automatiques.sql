-- =====================================================================
-- Numéro de l'élève attribué automatiquement quand l'établissement n'en donne pas (ajout manuel, import Excel, API).
--   - Il se suit dans l'établissement (0001, 0002…) et ne contient ni la classe ni l'année : il ne change jamais.
--   - Il continue après le plus grand numéro déjà saisi : 0457 donne 0458.
--   - Un numéro attribué puis supprimé ne sert jamais à un autre élève.
--   - Un établissement qui a ses propres numéros les garde.
-- Test : web/scripts/test-identifiants.mjs
-- =====================================================================
create table public.student_counters (
  school_id uuid primary key references public.schools (id) on delete cascade,
  last int not null
);
alter table public.student_counters enable row level security;
revoke all on public.student_counters from public, anon, authenticated;

create function public.next_student_no(p_school uuid) returns text
language plpgsql security definer set search_path = public as $$
declare n int; v_no text;
begin
  -- La ligne du compteur reste verrouillée jusqu'à la fin de l'ajout : deux ajouts simultanés n'ont jamais le même numéro.
  insert into student_counters (school_id, last) values (p_school, 0) on conflict (school_id) do update set last = student_counters.last;
  select greatest(c.last, coalesce((select max(s.matricule::int) from students s where s.school_id = p_school and s.matricule ~ '^\d{1,6}$'), 0))
    into n from student_counters c where c.school_id = p_school;
  loop
    n := n + 1;
    v_no := case when n < 10000 then to_char(n, 'FM0000') else n::text end;
    exit when not exists (select 1 from students s where s.school_id = p_school and login_key(s.matricule) = v_no);
  end loop;
  update student_counters set last = n where school_id = p_school;
  return v_no;
end $$;
revoke all on function public.next_student_no(uuid) from public, anon, authenticated;

create function public.student_no() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(new.matricule), '') = '' then
    new.matricule := case when tg_op = 'INSERT' then next_student_no(new.school_id) else old.matricule end;
  elsif login_key(new.matricule) = '' then
    raise exception 'Le numéro doit contenir au moins un chiffre ou une lettre sans accent.';
  end if;
  return new;
end $$;
revoke all on function public.student_no() from public, anon, authenticated;
create trigger student_no before insert or update of matricule on public.students for each row execute function public.student_no();

-- A-12, A12 et a 12 donnent le même identifiant à la connexion : un seul élève de l'établissement peut le porter.
create unique index students_login_unique on public.students (school_id, public.login_key(matricule));
