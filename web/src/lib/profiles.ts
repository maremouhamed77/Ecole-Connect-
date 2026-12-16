// Les 4 profils d'ÉcoleConnect, chacun avec sa couleur : on retrouve la même couleur sur le site
// et dans les espaces. Chaque profil ne voit que ce qui le concerne (cloisonnement par la base).
export type ProfileKey = "parents" | "eleves" | "enseignants" | "administration";
export type Feature = { title: string; text: string; slug?: string; icon: string };

export const PROFILES: {
  key: ProfileKey; label: string; short: string; space: string; spaceLabel: string;
  rights: string; gradient: string; solid: string; soft: string; ring: string; text: string;
  features: Feature[]; sees: string[]; hidden: string[];
}[] = [
  {
    key: "parents", label: "Parents", short: "Suivre la scolarité de ses enfants", space: "/espaces/parent", spaceLabel: "Espace parent", rights: "Consulte et justifie",
    gradient: "from-[#2563EB] to-[#7C5CFF]", solid: "bg-[#7C5CFF]", soft: "bg-[#7C5CFF]/10", ring: "ring-[#7C5CFF]/40", text: "text-[#6D4AFF]",
    features: [
      { title: "Notes et moyennes", text: "Chaque note dès sa saisie, avec la moyenne de la classe.", slug: "notes", icon: "notes" },
      { title: "Absences et retards", text: "Prévenu tout de suite, justification en ligne.", slug: "absences", icon: "absences" },
      { title: "Emploi du temps", text: "La semaine de chaque enfant et le cours du jour.", slug: "emplois-du-temps", icon: "edt" },
      { title: "Travail à faire", text: "Devoirs, dates limites et appréciations.", slug: "travail-a-distance", icon: "travail" },
      { title: "Cours en ligne", text: "Les séances à distance de la classe.", slug: "cours-en-ligne", icon: "cours" },
      { title: "Informations et agenda", text: "Réunions, congés et annonces de l'école.", icon: "infos" },
    ],
    sees: ["Uniquement ses propres enfants", "Leurs notes, absences, devoirs et emploi du temps", "Les informations destinées aux familles"],
    hidden: ["Les autres élèves et leurs notes", "Les outils et dossiers de l'administration", "Le journal et les paramètres de l'école"],
  },
  {
    key: "eleves", label: "Élèves", short: "Son parcours scolaire au clair", space: "/espaces/eleve", spaceLabel: "Espace élève", rights: "Consulte et rend ses devoirs",
    gradient: "from-[#19C3B1] to-[#2563EB]", solid: "bg-[#19C3B1]", soft: "bg-[#19C3B1]/10", ring: "ring-[#19C3B1]/40", text: "text-[#0E9F90]",
    features: [
      { title: "Emploi du temps", text: "Ses cours de la semaine, avec les salles.", slug: "emplois-du-temps", icon: "edt" },
      { title: "Mes notes", text: "Ses notes et ses moyennes par matière.", slug: "notes", icon: "notes" },
      { title: "Travail à faire", text: "Les devoirs et le rendu en ligne.", slug: "travail-a-distance", icon: "travail" },
      { title: "Cours en ligne", text: "Rejoindre la classe virtuelle en un clic.", slug: "cours-en-ligne", icon: "cours" },
      { title: "Cahier de la classe", text: "Le délégué note les devoirs donnés en classe.", icon: "delegue" },
    ],
    sees: ["Ses propres notes, absences et devoirs", "L'emploi du temps et les infos de sa classe"],
    hidden: ["Les notes et absences des autres élèves", "Tout ce qui relève de l'administration", "Aucune modification possible de ses notes ou absences"],
  },
  {
    key: "enseignants", label: "Enseignants", short: "L'appel, les notes et les devoirs", space: "/espaces/etablissement?profil=enseignant", spaceLabel: "Espace établissement", rights: "Saisit et modifie (ses classes)",
    gradient: "from-[#10B981] to-[#19C3B1]", solid: "bg-[#10B981]", soft: "bg-[#10B981]/10", ring: "ring-[#10B981]/40", text: "text-[#059669]",
    features: [
      { title: "Faire l'appel", text: "En quelques secondes, depuis le téléphone.", slug: "absences", icon: "absences" },
      { title: "Saisir les notes", text: "Évaluations, moyennes calculées toutes seules.", slug: "notes", icon: "notes" },
      { title: "Emploi du temps", text: "Son planning personnel de la semaine.", slug: "emplois-du-temps", icon: "edt" },
      { title: "Cours en ligne", text: "Ouvrir une salle de classe virtuelle.", slug: "cours-en-ligne", icon: "cours" },
      { title: "Travail à distance", text: "Donner un devoir et corriger les rendus.", slug: "travail-a-distance", icon: "travail" },
      { title: "Délégués de classe", text: "Ils notent les devoirs à votre place.", icon: "delegue" },
    ],
    sees: ["Uniquement ses classes et ses matières", "Les élèves de ses classes"],
    hidden: ["Les classes des autres enseignants", "Les dossiers administratifs des familles", "Le journal et les paramètres de l'école"],
  },
  {
    key: "administration", label: "Administration", short: "Piloter tout l'établissement", space: "/espaces/etablissement?profil=direction", spaceLabel: "Espace établissement", rights: "Gère et modifie tout",
    gradient: "from-[#E11D2E] to-[#F97316]", solid: "bg-[#E11D2E]", soft: "bg-[#E11D2E]/10", ring: "ring-[#E11D2E]/40", text: "text-[#E11D2E]",
    features: [
      { title: "Élèves", text: "Dossiers, inscriptions, import Excel.", slug: "eleves", icon: "eleves" },
      { title: "Enseignants", text: "Fiches, classes et matières attribuées.", slug: "enseignants", icon: "enseignants" },
      { title: "Classes et coefficients", text: "Niveaux, séries et coefficients.", slug: "classes", icon: "classes" },
      { title: "Emplois du temps", text: "La semaine type de chaque classe.", slug: "emplois-du-temps", icon: "edt" },
      { title: "Absences à valider", text: "Les justificatifs envoyés par les parents.", slug: "absences", icon: "absences" },
      { title: "Notes", text: "Toutes les évaluations de l'établissement.", slug: "notes", icon: "notes" },
      { title: "Informations et agenda", text: "Annonces aux familles ou aux enseignants.", icon: "infos" },
      { title: "Journal d'activité", text: "Toutes les actions sensibles enregistrées.", icon: "journal" },
    ],
    sees: ["Tout son établissement", "Les comptes de son équipe, des familles et des élèves"],
    hidden: ["Les autres établissements, totalement séparés"],
  },
];
