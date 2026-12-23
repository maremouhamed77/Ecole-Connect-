# ÉcoleConnect

> Une école connectée, une éducation mieux suivie.

Écosystème EdTech pour le Sénégal : **site commercial** + **plateforme SaaS multi-établissements**, sur le même backend.

- **Site privé** : sans connexion, seule la page de connexion est visible (photos à gauche, identifiant et mot de passe à droite), avec
  « mot de passe oublié » et « première connexion ». Les pages commerciales (`/presentation`, tarifs, démonstration…) et les captures
  (`/site/*`) demandent une connexion ; les pages ne s'ouvrent qu'au Super Administrateur, qui crée aussi les établissements.
- **Numéro d'identifiant** : l'élève se connecte avec son matricule (`login_email`) et ce numéro est affiché sur toutes ses pages, ses
  devoirs, l'appel, les notes et les bulletins.
- **Après le bac** (`superieur`, `formation_pro`) : pas d'espace parent, ni à l'écran ni en base (`has_role`, `my_schools`).
  Migration `20261224000018_acces_prive.sql`, test `tests/e2e/prive.mjs`.
- Parcours complet : demande sur le site → traitement par le Super Admin (statuts) → création de l'établissement en essai →
  identifiants → assistant de configuration en 10 étapes → génération des accès élèves/parents par classe → abonnement et factures.
- Plateforme : espaces Administration, Enseignant, Parent, Élève et Super Administrateur.

## Architecture

| Couche | Choix | Pourquoi |
|---|---|---|
| Base de données | PostgreSQL (Supabase) | Relationnel, règles de sécurité RLS dans la base |
| Authentification | Supabase Auth | E-mail ou identifiant, réinitialisation, sessions |
| Web (admin, enseignants, parents, élèves, super admin) | Next.js 16 + TypeScript + Tailwind 4 | Pages légères rendues côté serveur, formulaires sans JavaScript lourd |
| Mobile (plus tard) | Flutter | Utilisera la même base Supabase et les mêmes règles RLS |

**Isolation des établissements** : chaque table porte `school_id` ; les règles RLS (`supabase/migrations`)
garantissent qu'aucun utilisateur ne lit les données d'un autre établissement, même en appelant l'API directement.
Un rattachement entre deux écoles (élève, parent, enseignant, classe, compte) est refusé par des déclencheurs dans la base.
Tests d'intrusion entre deux écoles : `cd web && node --env-file=.env.local scripts/test-isolation.mjs` (base locale uniquement).
Le Super Administrateur ne voit que des statistiques agrégées ; un accès exceptionnel doit être justifié,
dure 2 h maximum, reste en lecture seule et apparaît dans le journal de l'établissement.

## Statuts d'activation

Demande : nouvelle → en attente de validation → démonstration programmée → établissement créé (ou refusée).
Établissement : essai gratuit → abonné actif → abonnement expiré (automatique à l'échéance) → suspendu.

## Design

**Identité par établissement** : chaque école choisit son logo et ses couleurs (Paramètres > Identité visuelle, couleurs proposées automatiquement depuis le logo). Vocabulaire « étudiants » pour le supérieur. Démo UNIPRO : `node --env-file=.env.local scripts/seed-unipro.mjs [--logo=logo.png --primary=#RRGGBB --secondary=#RRGGBB]` (après seed-demo). Tests : `tests/e2e/brand.mjs`.

**Animations (Motion, motion.dev)** : `web/src/components/motion.tsx` (LazyMotion + domAnimation, environ 30 Ko gzip). Révélations au défilement, cascades, onglets animés, transitions de pages et compteurs. `MotionConfig reducedMotion="user"` respecte « réduire les animations » ; sans JavaScript, le contenu reste visible (`noscript`) ; les chiffres sont rendus côté serveur. Vérification : `tests/e2e/motion-check.mjs`.

Système visuel inspiré des règles UI UX Pro Max pour un SaaS : police Plus Jakarta Sans, icônes Lucide (pas d'emojis),
bleu de confiance (#2563EB) sur bleu nuit, accent orange discret, cartes douces et grille « bento », transitions de 200 ms,
focus visible, `prefers-reduced-motion` respecté, aucun faux chiffre ni faux témoignage.

## Enseignement à distance

Pages séparées pour chaque espace : **Cours en ligne** et **Travail à distance** (administration, enseignant, élève, parent).
- Classes virtuelles : salle Jitsi Meet créée automatiquement (gratuite, sans compte) ou lien Zoom/Meet/Teams collé. Bouton « Rejoindre » actif 15 min avant ; la présence est enregistrée au clic (`/eleve/cours-en-ligne/rejoindre/[id]`).
- Ressources et devoirs : l'enseignant publie, l'élève rend en ligne (texte ou lien), l'enseignant donne une appréciation ; le parent suit les rendus et retards.
- Sécurité : migration `20261209000007_cours_distance.sql` (RLS + déclencheur de cohérence). Tests : `web/scripts/test-permissions.mjs` (65) et `tests/e2e/distance.mjs`.

## Vie scolaire (inspirée des espaces parents des logiciels de vie scolaire)

- Accueil parent et élève en tableau de bord : emploi du temps du jour, dernières notes et moyenne, travail à faire, absences, cours en ligne, agenda, informations. Choix de l'enfant pour les familles de plusieurs enfants.
- Notes : l'enseignant crée une évaluation (barème, coefficient, période) et saisit les notes ; familles : détail par matière avec moyenne, plus basse et plus haute de la classe (`evaluation_stats`, sans exposer les notes des autres), moyennes par matière et générale.
- Emplois du temps (semaine type) saisis par la direction ; appel par l'enseignant ; absences justifiées en ligne par les parents (`justify_attendance`) puis validées par la vie scolaire ; informations et agenda publiés par la direction.
- Migration `20261210000008_vie_scolaire.sql`. Tests : `web/scripts/test-permissions.mjs` (83) et `tests/e2e/vie-scolaire.mjs` (19).

## Production

- Hébergement : Vercel (projet `ecoleconnect`, dossier racine `web`), déployé à chaque envoi sur `main`.
- Base : Supabase `ecoleconnect`. L'adresse et la clé publique sont intégrées par défaut (`web/src/lib/supabase/env.ts`) ; seule `SUPABASE_SERVICE_ROLE_KEY` (secrète, création de comptes) se règle dans Vercel > Settings > Environment Variables.
- Guide complet : `deploy/MISE-EN-LIGNE.md`.

## Démarrer en local

Prérequis : Node 20+, Docker.

```bash
npx supabase start                       # base locale
cd web && cp .env.example .env.local     # renseigner les clés affichées par supabase start
npm install
node --env-file=.env.local scripts/seed-demo.mjs        # données de DÉMONSTRATION
node --env-file=.env.local scripts/test-permissions.mjs # 51 tests de permissions
npm run dev                               # http://127.0.0.1:3000

# Tests navigateur (Playwright) : parcours des 5 profils et parcours commercial complet
cd ../tests/e2e && npm i playwright exceljs && node e2e.mjs && node journey.mjs
```

**École neuve** : l'année en cours et les niveaux se créent en un clic depuis la page Classes (`components/setup-structure.tsx`), car la base
interdit au Super Administrateur d'écrire dans les données d'une école. Test : `tests/e2e/ecole-neuve.mjs`.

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
4. ✅ Notes et bulletins PDF · 5. ✅ Absences et retards · 6. ✅ Emplois du temps · 7. ✅ Informations et messagerie
8. ✅ Frais de scolarité et reçus · 9. ✅ Tableau de bord et exports

**Bulletins, frais, messages** (`tests/e2e/modules.mjs`) : un bulletin publié est figé dans `bulletins.data` ; un paiement ne se
modifie ni ne se supprime, il s'annule avec un motif ; une conversation n'est lisible que par ses deux côtés. Les écritures passent
par des fonctions SQL (`publish_bulletins`, `record_fee_payment`, `send_message`…), jamais par les tables.

**Environnement de démonstration** : `DEMO_LOGIN_ENABLED=true` active la connexion en un clic sur /demo (Super Administrateur). À n'activer que sur un
déploiement de démo séparé (projet Supabase distinct), jamais en production.

Intégrations en attente (non simulées) : Wave / Orange Money, SMS, Firebase Cloud Messaging, e-mails transactionnels (SMTP).
