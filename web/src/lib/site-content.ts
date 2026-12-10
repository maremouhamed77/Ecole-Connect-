// Contenu du site commercial. Statut honnête de chaque module : rien n'est annoncé comme disponible s'il ne l'est pas.
export type ModuleStatus = "disponible" | "en_developpement";
export const MODULES: { slug: string; title: string; short: string; bullets: string[]; status: ModuleStatus; image?: string }[] = [
  { slug: "eleves", title: "Gestion des élèves", short: "Dossiers complets, inscriptions, réinscriptions et historique scolaire.",
    bullets: ["Fiche élève complète et historique", "Import et export Excel", "Recherche et filtres instantanés", "Archivage sans perte de données"], status: "disponible", image: "/site/eleves.jpg" },
  { slug: "enseignants", title: "Gestion des enseignants", short: "Affectations aux classes et matières, comptes et autorisations.",
    bullets: ["Fiche professionnelle", "Affectation classes / matières", "Accès limité à leurs propres classes"], status: "disponible", image: "/site/enseignants.jpg" },
  { slug: "classes", title: "Classes, séries et coefficients", short: "Niveaux, séries L, S, techniques… et coefficients propres à votre établissement.",
    bullets: ["Niveaux et séries configurables", "Coefficients par classe", "Effectifs en temps réel"], status: "disponible", image: "/site/classe.jpg" },
  { slug: "notes", title: "Gestion des notes", short: "Saisie par les enseignants, moyennes automatiques, consultation immédiate par les familles.",
    bullets: ["Évaluations avec barème, coefficient et période", "Moyennes par matière et moyenne générale automatiques", "Moyenne, note la plus basse et la plus haute de la classe pour les familles"], status: "disponible" },
  { slug: "bulletins", title: "Bulletins automatiques", short: "Bulletins PDF avec moyennes, rangs, appréciations et décision du conseil.",
    bullets: ["Règles de calcul configurables", "Trimestres ou semestres", "Téléchargement par les familles"], status: "en_developpement" },
  { slug: "absences", title: "Absences et retards", short: "Appel numérique en classe et justification en ligne par les parents.",
    bullets: ["Appel en quelques secondes", "Motif envoyé en ligne par les parents", "Validation par la vie scolaire"], status: "disponible" },
  { slug: "emplois-du-temps", title: "Emplois du temps", short: "Par classe et par enseignant, consultables par les familles.",
    bullets: ["Semaine type par classe, avec les salles", "Emploi du temps personnel de chaque enseignant", "Cours du jour sur l'accueil des familles"], status: "disponible" },
  { slug: "cours-en-ligne", title: "Cours en ligne", short: "Classes virtuelles en direct, sur téléphone ou ordinateur, avec la présence enregistrée.",
    bullets: ["Salle de visioconférence créée en un clic (Jitsi, gratuit) ou votre lien Meet/Zoom", "Bouton « Rejoindre » pour les élèves 15 min avant", "Présence en ligne visible par l'enseignant, l'administration et les parents"], status: "disponible" },
  { slug: "travail-a-distance", title: "Travail à distance", short: "Ressources de cours, devoirs rendus en ligne et corrections.",
    bullets: ["Devoirs avec date limite", "Rendu en ligne par l'élève (texte ou lien)", "Appréciation de l'enseignant, suivi par les parents"], status: "disponible" },
  { slug: "finances", title: "Gestion financière", short: "Frais de scolarité, paiements, soldes et reçus PDF.",
    bullets: ["Suivi des soldes et retards", "Reçus PDF", "Wave et Orange Money : intégration prévue via un prestataire agréé"], status: "en_developpement" },
  { slug: "communication", title: "Communication parents-école", short: "Annonces, convocations, réunions et notifications.",
    bullets: ["Notifications dans l'application", "Convocations et réunions", "SMS urgents : intégration prévue"], status: "en_developpement" },
  { slug: "statistiques", title: "Statistiques et rapports", short: "Tableaux de bord, exports PDF et Excel.",
    bullets: ["Tableau de bord de direction", "Exports Excel", "Rapports administratifs"], status: "en_developpement", image: "/site/admin.jpg" },
];

export const PROBLEMS = [
  { pb: "Gestion administrative compliquée", sol: "Un dossier numérique unique par élève, des classes et coefficients configurés une fois, des imports Excel." },
  { pb: "Communication difficile avec les parents", sol: "Chaque parent dispose d'un espace sécurisé pour suivre ses enfants, sur son téléphone." },
  { pb: "Suivi des notes peu centralisé", sol: "Les enseignants saisissent, l'administration valide, les moyennes se calculent avec les coefficients." },
  { pb: "Gestion manuelle des absences", sol: "L'appel se fait sur téléphone en classe ; les familles sont prévenues." },
  { pb: "Difficulté à suivre les paiements", sol: "Frais, paiements, soldes et reçus au même endroit, avec la liste des retards." },
];

export const AUDIENCES = [
  { key: "administration", title: "Pour les administrations", color: "from-electric to-violet", image: "/site/admin.jpg",
    points: ["Vue d'ensemble de l'établissement en un coup d'œil", "Dossiers élèves et enseignants centralisés", "Import des listes existantes depuis Excel", "Journal de toutes les actions sensibles", "Accès par fonction : proviseur, censeur, secrétariat…"] },
  { key: "enseignants", title: "Pour les enseignants", color: "from-turquoise to-electric", image: "/site/enseignant.jpg",
    points: ["Ses classes et ses listes d'élèves sur téléphone", "Appel et saisie des notes (prochaines versions)", "Accès limité à ses classes et matières", "Moins de papier, moins de recopie"] },
  { key: "parents", title: "Pour les parents", color: "from-violet to-turquoise", image: "/site/parent.jpg",
    points: ["Un seul compte pour tous ses enfants", "Classe, matières, coefficients et enseignants", "Notes, absences et bulletins (prochaines versions)", "Uniquement les informations de ses propres enfants"] },
  { key: "eleves", title: "Pour les élèves", color: "from-sky to-electric", image: "/site/eleve.jpg",
    points: ["Son parcours scolaire clair, sur téléphone", "Emploi du temps et devoirs (prochaines versions)", "Connexion par identifiant, sans e-mail obligatoire", "Aucune modification possible de ses données officielles"] },
];
