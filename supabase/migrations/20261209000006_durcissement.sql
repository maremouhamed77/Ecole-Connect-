-- Durcissement des droits (recommandations du conseiller de sécurité Supabase)
-- Aucune fonction n'est appelable sans connexion, sauf l'envoi d'une demande du site.
revoke execute on all functions in schema public from public, anon;
grant execute on function public.submit_lead(text,text,text,text,text,text,integer,text,text,text,text) to anon;
-- Fonctions internes : jamais via l'API
revoke execute on function public.audit_trigger() from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
revoke execute on function public.user_id_by_email(text) from authenticated;
revoke execute on function public.refresh_school_statuses() from authenticated;
revoke execute on function public.next_invoice_number() from authenticated;
grant execute on function public.my_schools() to authenticated;

alter function public.protect_profile() set search_path = public;
alter function public.protect_school_billing() set search_path = public;
alter function public.check_same_school() set search_path = public;
