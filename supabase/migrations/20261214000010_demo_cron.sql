-- Démonstration publique : remise à zéro complète chaque nuit (3 h, heure de Dakar = UTC)
-- et rétablissement des mots de passe des comptes démo toutes les 10 minutes.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('demo-reset-nuit', '0 3 * * *', $$select public.reset_demo_school()$$);
select cron.schedule('demo-comptes', '*/10 * * * *', $$
  select public.demo_user(e, n, u) from (values
    ('proviseur@demo.ecoleconnect.test','Fatou Sall (Proviseur démo)',null),
    ('secretariat@demo.ecoleconnect.test','Secrétariat (démo)','secretariat'),
    ('prof.maths@demo.ecoleconnect.test','Ousmane Ndiaye','prof.maths'),
    ('eleve.awa@demo.ecoleconnect.test','Awa Diop','awa.diop'),
    ('parent.diop@demo.ecoleconnect.test','Mamadou Diop','parent.diop')) v(e, n, u)
$$);
