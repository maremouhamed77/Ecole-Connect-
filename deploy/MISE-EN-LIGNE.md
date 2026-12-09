# Mettre ÉcoleConnect en ligne (Supabase + Vercel, offres gratuites)

Durée : environ 30 minutes. Aucune carte bancaire n'est nécessaire pour démarrer.

## 1. Base de données : Supabase

1. Créez un compte sur https://supabase.com, puis **New project**.
   - Nom : `ecoleconnect` · Région : **West EU (Paris)** ou **Frankfurt**, les plus proches du Sénégal.
   - Notez le mot de passe de la base dans un endroit sûr.
2. Ouvrez **SQL Editor**, collez tout le fichier `deploy/schema-complet.sql`, puis cliquez sur **Run**.
   Faites-le une seule fois, sur un projet vide. Cela crée les tables, la sécurité par établissement et les formules d'abonnement.
3. **Authentication > Sign In / Providers** : désactivez « Allow new users to sign up ».
   Les comptes sont créés uniquement par ÉcoleConnect et par les écoles.
4. **Project Settings > API Keys** : copiez l'**URL du projet**, la clé **anon / publishable** et la clé **service_role / secret**.
   La clé secrète ne doit jamais être envoyée par message ni mise dans le code.

## 2. Code : GitHub

Le code est envoyé dans un dépôt **privé** de votre compte GitHub.

## 3. Hébergement : Vercel

1. Créez un compte sur https://vercel.com avec **Continue with GitHub**.
2. **Add New > Project**, puis choisissez le dépôt `ecoleconnect`.
3. **Root Directory** : `web`. Le framework (Next.js) est détecté tout seul.
4. **Environment Variables** :

| Nom | Valeur |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | clé service_role / secret |
| `NEXT_PUBLIC_SITE_URL` | adresse du site, ex. `https://ecoleconnect.vercel.app` |

Ne mettez **pas** `DEMO_LOGIN_ENABLED` en production : la démo en un clic reste désactivée.

5. Cliquez sur **Deploy**. Le site est en ligne au bout de 2 à 3 minutes.

## 4. Après le premier déploiement

1. Dans Supabase, ouvrez **Authentication > URL Configuration**.
   - Site URL : l'adresse Vercel.
   - Redirect URLs : `https://VOTRE-ADRESSE/auth/callback`. Ce lien sert à la réinitialisation des mots de passe.
2. Créez votre compte **Super Administrateur** :
   - Dans **Authentication > Users > Add user**, saisissez votre e-mail et un mot de passe solide, puis cochez « Auto confirm ».
   - Dans **SQL Editor**, exécutez la requête suivante :
     ```sql
     update public.profiles set is_super_admin = true
     where id = (select id from auth.users where email = 'VOTRE-EMAIL');
     ```
3. Connectez-vous sur `/connexion`. Depuis le Super Admin, créez UNIPRO ou convertissez sa demande, puis réglez son logo et ses couleurs.

## Nom de domaine (plus tard)

Pour utiliser par exemple `ecoleconnect.sn`, ouvrez Vercel > Project > Settings > Domains, puis mettez à jour `NEXT_PUBLIC_SITE_URL` et la configuration Supabase.

## Limites des offres gratuites, à surveiller

- Supabase gratuit : un projet inactif pendant 7 jours est mis en pause. Une école qui l'utilise chaque jour n'est pas concernée. Passez à l'offre Pro (25 $/mois) dès qu'une école paie.
- E-mails Supabase (réinitialisation de mot de passe) : leur nombre est limité. Un fournisseur SMTP sera à brancher, ce qui est déjà prévu dans la feuille de route.
