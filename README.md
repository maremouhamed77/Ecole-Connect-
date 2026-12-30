# ÉcoleConnect

> Une école connectée, une éducation mieux suivie.

Écosystème EdTech pour le Sénégal : **site commercial** + **plateforme SaaS multi-établissements**, sur le même backend.

- **Site privé** : sans connexion, on ne voit que la page de connexion (`/`), la création de compte (`/compte`), la demande d'un
  établissement et « mot de passe oublié ». Les pages commerciales (`/presentation`, tarifs, démonstration…) et les captures
  (`/site/*`) demandent une connexion ; les pages ne s'ouvrent qu'au Super Administrateur.
- **Une seule connexion, le préfixe ouvre l'espace** (migration `20261224000019_identifiants.sql`, `lib/identifiants.ts`) :

  | Personne | Identifiant | Lecture |
  |---|---|---|
  | Élève | `ELV-0001-0457` | code de l'établissement, numéro de l'élève |
  | Étudiant | `ETU-L-0001-0457` | cycle (L licence, M master, D doctorat, F formation pro.), code, numéro |
  | Parent/Tuteur | `PAR-0001-0457` | le numéro de son enfant, avec son propre compte et son mot de passe |
  | Enseignant | `PROF-0001-12` | code de l'établissement, rang |
  | Administration | `ADM-LYC-26-001` | type (LYC, COL, SUP, FOR, ECO), année d'inscription, rang ; `-2` pour le deuxième administrateur |
  | Super Administrateur | `PLT-12345` | tiré au hasard |

  Le cycle vient du niveau de la classe (`levels.cycle`, déduit du nom, corrigeable dans Paramètres) et n'est pas vérifié à la connexion :
  un étudiant qui passe en master peut garder son ancien identifiant.
  Deux registres séparés : `school_codes` (code court, jamais réattribué) et `schools.enroll_no` (année et rang). Tout est attribué par la
  base, à partir de 9001 et 901 pour les écoles fictives. Le préfixe oriente, les droits viennent toujours de `memberships`.
  `login_lookup` ne répond que si le mot de passe est juste, et bloque après 10 essais. Un compte d'avant (`profiles.legacy_login`) entre
  encore avec son e-mail jusqu'à sa première connexion avec un identifiant, affiché sur `/mon-identifiant`.
- **Numéro de l'élève attribué automatiquement** (migration `20261224000024_identifiants_automatiques.sql`) : sans numéro saisi, à la main
  comme par Excel, la base donne le suivant de l'établissement (`0001`, `0002`…, ou `0458` après `0457`), sans la classe. Un numéro attribué
  n'est jamais redonné, et une école qui a ses numéros les garde. `A-12` et `A12` comptent comme le même numéro. À l'import, une ligne sans
  numéro au même nom et à la même date de naissance (ou sans date) qu'un élève connu est ignorée et signalée.
  Tests : `web/scripts/test-identifiants.mjs` (22) et `tests/e2e/identifiants.mjs` (11).
- **Élève mineur** (migration `20261224000028_mineurs_tuteurs.sql`) : son identifiant et son mot de passe ne sont remis qu'à la demande d'un
  parent/tuteur rattaché, enregistrée sur la fiche (qui, comment, quand ; table `student_access_requests`, inscrite au journal). Sans demande, la
  base ne donne pas l'identifiant ELV et refuse le compte comme le nouveau mot de passe ; un compte déjà ouvert continue de fonctionner.
  Mineur : moins de 18 ans, ou date de naissance absente. Après le bac, la règle ne s'applique pas. Le numéro de l'élève reste affiché.
  **Lien de parenté** obligatoire à chaque rattachement (`lib/parente.ts`) ; « parent », l'ancienne valeur par défaut, s'affiche « lien à
  préciser ». À l'écran : « Parents/Tuteurs ». Tests : `web/scripts/test-mineurs.mjs` (25) et `tests/e2e/mineurs.mjs` (10).
- **Accès de l'équipe** (migration `20261230000029_roles_direction.sql`, à appliquer AVANT le déploiement du code) : `memberships.staff_role` vaut
  direction, administration, surveillant ou comptable. `is_school_admin` ne couvre que les deux premiers ; toute page ou règle nouvelle leur est
  donc réservée, sauf ouverture explicite (`can_manage_attendance`, `can_manage_fees` ; à l'écran `lib/staff.ts` et `requireRole("admin", …)`).
  Seule la direction gère l'équipe et supprime un dossier. Les notes médicales sont dans `student_medical`, invisibles des enseignants et des
  familles. Tests : `web/scripts/test-isolation.mjs` (279) et `tests/e2e/roles.mjs` (13, après `select reset_demo_school()`).
- **Créer un compte** : toujours avec l'identifiant et le mot de passe provisoire remis par l'établissement. Une direction dépose une
  demande (`/nouvel-etablissement`, table `leads`) : l'établissement n'existe qu'après validation dans Super Admin > Demandes.
- L'identifiant de l'élève est affiché sur toutes ses pages, son numéro sur ses devoirs, l'appel, les notes et les bulletins.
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

**Affichage clair (par défaut) ou sombre** : réglage personnel dans Paramètres, Mon profil et le bouton de profil. Il est gardé dans le
cookie `ec_theme` de l'appareil et posé par le serveur sur `<html data-theme>` (`lib/theme.ts`, `components/theme.tsx`). Palette claire tirée
du logo : bleu nuit `#0B2545` (textes, titres), bleu d'action `#2563EB`, bleu ciel `#5FB0F5` (sélections `#E8F3FE`), ambre `#F4A100` (actions
importantes), fond `#F8FBFF`, menu, connexion et cartes blancs, pastilles en teintes pâles (`softTint`) ; le rouge est réservé aux alertes. Dans une page, garder les classes habituelles (`bg-white`,
`text-navy`, `text-slate-*`) : `.app` les traduit en sombre. Dans le cadre, utiliser `page`, `panel`, `fg`, `fg-soft`, `line`. Une couleur
d'école trop pâle est foncée juste assez pour rester lisible (`readable`, `lib/brand.ts`). Les pages commerciales gardent leur fond sombre.
Test : `tests/e2e/affichage.mjs` (réglage, et contraste des textes de toutes les pages dans les deux affichages).

Système visuel inspiré des règles UI UX Pro Max pour un SaaS : police Plus Jakarta Sans, icônes Lucide (pas d'emojis),
bleu de confiance (#2563EB) et bleu nuit, ambre discret, cartes douces et grille « bento », transitions de 200 ms,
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

## Matières et fiche de l'élève

- Chaque matière a un code unique dans l'école (`subjects.code`), déduit du nom si on le laisse vide (`lib/matieres.ts`) et modifiable.
- `/admin/matieres/[id]` : professeurs affectés, classes, coefficients ; l'affectation se fait ici ou sur la fiche de la classe.
- Fiche de l'élève (`components/student-results.tsx`) : notes de toutes les matières de la classe, représentées par leur seul code, moyennes
  (mêmes calculs que l'espace famille, évaluations publiées), absences et retards datés de l'année.
- Tests : `web/scripts/test-matieres.mjs` et `tests/e2e/matieres.mjs`.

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

# Parcours complet d'une école (demande, configuration, comptes, factures, suspension, mot de passe oublié) :
# node --env-file=web/.env.local tests/e2e/parcours-ecole.mjs
# node --env-file=web/.env.local tests/e2e/grande-ecole.mjs   (plus de 1 000 élèves ; lire une longue liste avec allRows, lib/all-rows.ts)
# Tests navigateur (Playwright) : parcours des 5 profils et parcours commercial complet
cd ../tests/e2e && npm i playwright exceljs && node e2e.mjs && node journey.mjs
```

**École neuve** : l'année en cours et les niveaux se créent en un clic depuis la page Classes (`components/setup-structure.tsx`), car la base
interdit au Super Administrateur d'écrire dans les données d'une école. Test : `tests/e2e/ecole-neuve.mjs`.

**Étape qui manque** : quand une liste de choix est vide parce qu'il faut d'abord créer autre chose (classe, matière, enseignant, élève…),
`<Field missing={etape("classes", classes)}>` affiche un bouton « i » jaune à côté du nom du champ : pourquoi, où aller, et le lien.
Il disparaît dès que la liste est remplie. Textes : `web/src/lib/etapes.ts`. Même test.

## Comptes de démonstration (fictifs) — mot de passe `Demo2026!`

On se connecte avec l'identifiant attribué par la base (`select * from my_login_ids()` ou page Utilisateurs), pas avec ces adresses.

| Espace | Compte (`@demo.ecoleconnect.test`) | Identifiant |
|---|---|---|
| Super Administrateur | `superadmin` | `PLT-…` |
| Administration (Proviseur, Secrétariat) | `proviseur`, `secretariat` | `ADM-LYC-26-901`, `-2` |
| Enseignant | `prof.maths` | `PROF-9001-1` |
| Parent (2 enfants) | `parent.diop` | `PAR-9001-` + numéro d'un enfant |
| Élève | `eleve.awa` | `ELV-9001-` + son numéro |
| Admin d'un 2ᵉ établissement (test d'isolement) | `admin2` | `ADM-LYC-26-902` |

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

## Qui peut écrire à qui

| | Administration | Enseignant | Élève / étudiant | Parent |
|---|---|---|---|---|
| **Parent** | oui | **non** | non | non |
| **Élève / étudiant** | oui | ses enseignants | non | non |
| **Enseignant** | oui | ses collègues | ses élèves | **non** |
| **Administration** | | oui | oui | oui (pas après le bac) |

- Aucun contact direct entre un parent et un enseignant, pour éviter les pressions et les arrangements. Une contrainte de la base (`conversations_pas_parent_enseignant`) le refuse, quel que soit le chemin.
- `message_recipients` donne la liste des destinataires ; `open_conversation` n'accepte qu'un destinataire de cette liste.
- L'échange entre un enseignant et un élève est privé. L'un des deux peut le signaler (`report_conversation`) : l'administration le lit alors, sans pouvoir y écrire, jusqu'à ce qu'elle le marque comme traité (`close_conversation_report`). L'autre n'est pas prévenu.
- Migration `20261224000027_qui_ecrit_a_qui.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-messages.mjs` (51) et `tests/e2e/modules.mjs` (15).

## Vie de l'école (rubriques propres à chaque établissement)

- Une liste déroulante dans le menu de chaque espace. Les rubriques (`life_sections`) appartiennent à l'établissement : il les renomme, masque, ordonne, ajoute, et choisit qui les voit. Modèle de départ selon le type (`life_template`).
- Fiches avec photos et PDF (stockage privé `vie-ecole`, 10 Mo), inscriptions (`set_participation`), sorties inscrites par un parent sauf après le bac, parrainage en binômes, idées des délégués acceptées ou non par la direction (`decide_idea`).
- Migration `20261224000020_vie_ecole.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-vie-ecole.mjs` (57) et `tests/e2e/vie-ecole.mjs` (12).

## Ce que l'administration tire de sa base

- **Élèves à suivre** (`/admin/suivi`, `student_alerts`) : absences, retards, baisse ou moyenne basse, toujours avec les chiffres et jamais avec un score. Une baisse est comparée à celle de la classe. Seuils réglables par école (`followup_rules`), actions notées dans `student_followups`, invisibles hors de l'administration.
- **Actions conseillées** (`web/src/lib/conseils.ts`) : règles lisibles selon la raison du signalement, la matière (`student_subjects`) et ce qui a déjà été fait (`student_followups.advice`). Affichées sur l'accueil, dans `/admin/suivi` et sur la fiche élève. « Préparer le message » ouvre un brouillon ; rien ne part seul. Migration `20261224000023_actions_conseillees.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-conseils.mjs` (26, sans base).
- **Documents en un clic** (`/admin/documents`, `issue_documents`) : certificat, attestation, carte (cadre photo à coller), à l'unité ou par classe. Numéro sans doublon, copie figée, registre consultable.
- **Heures des vacataires** (`/admin/heures`) : prévu = emploi du temps moins les jours sans cours ; fait = appel du jour même (`record_roll_call`), sinon constat de l'administration. État mensuel figé à la validation, PDF et Excel. Le taux horaire est dans `teacher_contracts`, car `teachers` est lisible par les collègues et les familles.
- Migration `20261224000021_valeur_administration.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-administration.mjs` (85) et `tests/e2e/administration.mjs` (16).
- **Dossiers incomplets** (`/admin/dossiers`) : l'école choisit ses pièces (`required_documents` : par niveau, nouveaux seulement, chaque année), pointe ce qu'elle reçoit (`mark_documents`, à l'unité ou par classe) et relance les responsables. Avec un compte : `remind_documents`, dans la messagerie, jamais deux fois le même jour (7 jours pour une relance groupée). Sans compte : WhatsApp s'ouvre avec le message écrit, la personne l'envoie elle-même (bloqué en démonstration). Le parent voit la liste dans « Documents à fournir » (`my_documents`). Aucune copie de pièce n'est stockée.
- Migration `20261224000022_documents_manquants.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-dossiers.mjs` (84) et `tests/e2e/dossiers.mjs` (14).

- **Impayés à relancer** (`/admin/impayes`) : élèves en retard de paiement, du plus gros montant au plus petit, avec le détail des échéances (`fee_late_lines`, même règle que `student_balances` : les paiements couvrent les plus anciennes d'abord). Relance par la messagerie (`remind_late_fees` : jamais deux fois le même jour, 7 jours pour une relance groupée) ou par WhatsApp (message prêt, envoyé par la personne ; bloqué en démonstration). Le montant de chaque relance est gardé (`fee_reminders`). Ouvert à la direction, à l'administration et au comptable (`can_manage_fees`). Aucune relance automatique, aucune sanction : le message propose de demander un délai.
- Migration `20261230000035_relance_impayes.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-impayes.mjs` (65) et `tests/e2e/impayes.mjs` (11).

## Version bêta (écoles d'essai)

- `/super-admin/beta` crée une école d'essai (`schools.beta`, toujours `is_demo`, code 9001+) et la remplit de personnes fictives (`fill_beta_school` :
  4 classes, 60 élèves, 8 enseignants, notes, absences, frais). La fonction refuse toute école réelle ou déjà remplie. Au vrai démarrage, on crée un établissement neuf.
- Un bandeau rappelle sur toutes les pages de ne saisir aucune vraie donnée d'élève. « Donner mon avis » enregistre l'avis avec la page (`beta_feedback`), lu par le Super Admin seul.
- Migration `20261230000030_ecole_beta.sql`, à appliquer AVANT le déploiement du code. Test : `tests/e2e/beta.mjs` (8).

## Évaluation des professeurs par les élèves

- L'administration (`/admin/evaluations`) ou le Super Admin (fiche d'un établissement) active une période. Hors période, l'élève ne voit rien ; pendant, `/eleve/evaluations` apparaît en tête de son menu.
- Une note de 1 à 5 étoiles et une justification obligatoire (10 à 500 caractères) par professeur de sa classe, une seule fois, sans modification.
- Anonymat : `teacher_survey_answers` ne contient ni élève, ni classe, ni date. `teacher_survey_votes` note seulement qui a déjà répondu et n'est lisible par aucun compte. Résultats réservés à l'administration de l'école, après une clôture définitive, à partir de 5 notes par professeur. Limite : une personne ayant un accès technique direct à la base pourrait rapprocher les deux tables par l'ordre d'enregistrement.
- Migration `20261224000026_evaluation_professeurs.sql`, à appliquer AVANT le déploiement du code. Tests : `web/scripts/test-evaluations.mjs` (69) et `tests/e2e/evaluations.mjs` (9).
