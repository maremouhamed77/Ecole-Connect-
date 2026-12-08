-- Journal technique du Super Administrateur : uniquement les objets de la plateforme,
-- jamais les données scolaires (élèves, enseignants, notes…).
create policy audit_platform on public.audit_logs for select to authenticated using (
  public.is_super_admin()
  and entity in ('schools','leads','invoices','support_access_grants','support_tickets','plans')
);
create trigger audit after insert or update or delete on public.plans
  for each row execute function public.audit_trigger();

create or replace function public.next_invoice_number() returns text
language sql security definer set search_path = public as $$
  select 'EC-' || to_char(current_date, 'YYYY') || '-' || lpad(nextval('public.invoice_seq')::text, 5, '0')
$$;
revoke execute on function public.next_invoice_number() from public, anon, authenticated;
grant execute on function public.next_invoice_number() to service_role;
