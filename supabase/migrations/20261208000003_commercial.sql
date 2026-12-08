-- =====================================================================
-- Étape 2 : site commercial, demandes, activation, factures, assistance, onboarding
-- =====================================================================
alter type public.school_status add value if not exists 'expire';

alter table public.schools
  add column if not exists onboarding_step integer not null default 1,
  add column if not exists onboarding_done boolean not null default false;

alter table public.plans
  add column if not exists features jsonb not null default '[]'::jsonb,
  add column if not exists highlighted boolean not null default false,
  add column if not exists sort_order integer not null default 0;

-- Tarifs visibles sur le site public
create policy plans_public on public.plans for select to anon using (active);

-- ---------------------------------------------------------------------
-- Demandes commerciales (site public → Super Admin)
-- ---------------------------------------------------------------------
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('demo','inscription','devis','contact')),
  school_name text not null,
  contact_name text not null,
  contact_role text,
  phone text not null,
  email text not null,
  student_count integer,
  school_type text,
  city text,
  plan_code text,
  message text,
  status text not null default 'nouvelle'
    check (status in ('nouvelle','en_attente','demo_programmee','convertie','refusee')),
  demo_at timestamptz,
  internal_notes text,
  school_id uuid references public.schools(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.leads enable row level security;
create policy leads_super on public.leads for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- Seule porte d'entrée publique : validation côté base + limitation simple anti-abus
create or replace function public.submit_lead(
  p_kind text, p_school_name text, p_contact_name text, p_contact_role text, p_phone text, p_email text,
  p_student_count integer, p_school_type text, p_city text, p_plan_code text, p_message text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_kind not in ('demo','inscription','devis','contact') then raise exception 'Type de demande invalide'; end if;
  if length(trim(coalesce(p_school_name,''))) < 2 then raise exception 'Nom de l''établissement obligatoire'; end if;
  if length(trim(coalesce(p_contact_name,''))) < 2 then raise exception 'Nom du responsable obligatoire'; end if;
  if coalesce(p_email,'') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Adresse e-mail invalide'; end if;
  if coalesce(p_phone,'') !~ '^\+?[0-9 ]{7,20}$' then raise exception 'Numéro de téléphone invalide'; end if;
  if length(coalesce(p_message,'')) > 3000 then raise exception 'Message trop long'; end if;
  if (select count(*) from public.leads where lower(email) = lower(p_email) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Trop de demandes envoyées. Réessayez plus tard.';
  end if;
  insert into public.leads(kind, school_name, contact_name, contact_role, phone, email, student_count, school_type, city, plan_code, message)
  values (p_kind, trim(p_school_name), trim(p_contact_name), nullif(trim(p_contact_role),''), trim(p_phone), lower(trim(p_email)),
          p_student_count, p_school_type, nullif(trim(p_city),''), p_plan_code, nullif(trim(p_message),''))
  returning id into v_id;
  return v_id;
end $$;
grant execute on function public.submit_lead(text,text,text,text,text,text,integer,text,text,text,text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Factures d'abonnement (paiements enregistrés manuellement ; aucun paiement en ligne simulé)
-- ---------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  number text not null unique,
  label text not null,
  period_start date not null,
  period_end date not null,
  amount_xof integer not null check (amount_xof >= 0),
  due_on date not null,
  status text not null default 'a_payer' check (status in ('a_payer','payee','annulee')),
  paid_on date,
  payment_method text check (payment_method in ('especes','virement','cheque','wave','orange_money','autre')),
  payment_reference text,
  created_at timestamptz not null default now(),
  check (period_end >= period_start)
);
alter table public.invoices enable row level security;
create policy invoices_super on public.invoices for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy invoices_school on public.invoices for select to authenticated
  using (public.is_school_admin(school_id));
create sequence public.invoice_seq;

-- ---------------------------------------------------------------------
-- Assistance (tickets établissement → ÉcoleConnect)
-- ---------------------------------------------------------------------
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  subject text not null check (length(trim(subject)) >= 3),
  message text not null check (length(trim(message)) >= 5),
  priority text not null default 'normale' check (priority in ('basse','normale','urgente')),
  status text not null default 'ouvert' check (status in ('ouvert','en_cours','resolu')),
  response text,
  responded_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.support_tickets enable row level security;
create policy tickets_super on public.support_tickets for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
create policy tickets_school_read on public.support_tickets for select to authenticated
  using (public.is_school_admin(school_id));
create policy tickets_school_insert on public.support_tickets for insert to authenticated
  with check (public.is_school_admin(school_id) and created_by = auth.uid() and status = 'ouvert' and response is null);

-- Un établissement « expiré » garde l'accès en consultation ; seul « suspendu » bloque (cf. has_role).
-- Passage automatique en « expiré » (à planifier quotidiennement en production via pg_cron).
create or replace function public.refresh_school_statuses() returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.schools set status = 'expire'
  where (status = 'essai' and trial_ends_on < current_date)
     or (status = 'actif' and subscription_ends_on < current_date);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.refresh_school_statuses() from public, anon, authenticated;
grant execute on function public.refresh_school_statuses() to service_role;

do $$
declare t text;
begin
  foreach t in array array['leads','invoices','support_tickets'] loop
    execute format('create trigger audit after insert or update or delete on public.%I
                    for each row execute function public.audit_trigger()', t);
  end loop;
end $$;
