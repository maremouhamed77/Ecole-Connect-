-- =====================================================================
-- Identité visuelle par établissement : couleurs et logo
-- =====================================================================
alter table public.schools
  add column brand_primary text not null default '#2563EB'
    check (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
  add column brand_secondary text not null default '#0B2545'
    check (brand_secondary ~ '^#[0-9A-Fa-f]{6}$');

-- Logo stocké à part (pas de copie dans le journal, pas chargé avec chaque fiche école)
create table public.school_logos (
  school_id uuid primary key references public.schools(id) on delete cascade,
  mime text not null check (mime in ('image/png','image/jpeg','image/webp')),
  data text not null check (length(data) <= 400000), -- base64, ~300 Ko max
  updated_at timestamptz not null default now()
);
alter table public.school_logos enable row level security;
create policy logos_read on public.school_logos for select to authenticated
  using (public.is_member(school_id) or public.is_super_admin());
create policy logos_write on public.school_logos for all to authenticated
  using (public.is_school_admin(school_id) or public.is_super_admin())
  with check (public.is_school_admin(school_id) or public.is_super_admin());

drop function public.my_schools();
create function public.my_schools()
returns table (school_id uuid, school_name text, school_code text, status public.school_status,
               logo_url text, role public.app_role, staff_title text,
               brand_primary text, brand_secondary text, logo_version bigint, school_type text)
language sql stable security definer set search_path = public as $$
  select s.id, s.name, s.code, s.status, s.logo_url, m.role, m.staff_title,
         s.brand_primary, s.brand_secondary, extract(epoch from l.updated_at)::bigint, s.school_type::text
  from public.memberships m join public.schools s on s.id = m.school_id
  left join public.school_logos l on l.school_id = s.id
  where m.user_id = auth.uid() and m.active
  order by s.name, m.role
$$;
revoke execute on function public.my_schools() from public, anon;
grant execute on function public.my_schools() to authenticated;
