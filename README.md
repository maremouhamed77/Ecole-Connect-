# ÉcoleConnect

> Une école connectée, une éducation mieux suivie.

Plateforme SaaS multi-établissements de gestion scolaire (Sénégal). Version 1 : authentification et rôles,
établissements, élèves, enseignants, parents, classes, matières et coefficients.

## Architecture

| Couche | Choix | Pourquoi |
|---|---|---|
| Base de données | PostgreSQL (Supabase) | Relationnel, règles de sécurité RLS dans la base |
| Authentification | Supabase Auth | E-mail ou identifiant, réinitialisation, sessions |
| Web (admin, enseignants, parents, élèves, super admin) | Next.js 16 + TypeScript + Tailwind 4 | Pages légères rendues côté serveur, formulaires sans JavaScript lourd |
| Mobile (plus tard) | Flutter | Utilisera la même base Supabase et les mêmes règles RLS |

**Isolation des établissements** : chaque table porte `school_id` ; les règles RLS (`supabase/migrations`)
garantissent qu'aucun utilisateur ne lit les données d'un autre établissement, même en appelant l'API directement.
Le Super Administrateur ne voit que des statistiques agrégées ; un accès exceptionnel doit être justifié,
dure 2 h maximum, reste en lecture seule et apparaît dans le journal de l'établissement.

## Démarrer en local

Prérequis : Node 20+, Docker.

```bash
npx supabase start                       # base locale
cd web && cp .env.example .env.local     # renseigner les clés affichées par supabase start
npm install
node --env-file=.env.local scripts/seed-demo.mjs        # données de DÉMONSTRATION
node --env-file=.env.local scripts/test-permissions.mjs # 38 tests de permissions
npm run dev                               # http://127.0.0.1:3000
```

## Comptes de démonstration (fictifs) — mot de passe `Demo2026!`

| Espace | Identifiant |
|---|---|
| Super Administrateur | `superadmin@demo.ecoleconnect.test` |
| Administration (Proviseur) | `proviseur@demo.ecoleconnect.test` |
| Administration (Secrétariat) | `secretariat@demo.ecoleconnect.test` |
| Enseignant | `prof.maths` |
| Parent (2 enfants) | `parent.diop` |
| Élève | `awa.diop` |
| Admin d'un 2ᵉ établissement (test d'isolement) | `admin2@demo.ecoleconnect.test` |

## Feuille de route

1. ✅ Authentification et rôles · 2. ✅ Établissements · 3. ✅ Élèves, enseignants, classes
4. Notes et bulletins PDF · 5. Absences et retards · 6. Emplois du temps · 7. Notifications
8. Gestion financière · 9. Tableaux de bord et statistiques

Intégrations en attente (non simulées) : Wave / Orange Money, SMS, Firebase Cloud Messaging, e-mails transactionnels (SMTP).
