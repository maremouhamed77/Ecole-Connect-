// Modules prévus dans l'ordre du cahier des charges (non encore développés : aucune donnée simulée)
export const UPCOMING: Record<string, { title: string; step: string; items: string[] }> = {
  notes: {
    title: "Notes et bulletins", step: "Étape 4",
    items: ["Saisie des évaluations par l'enseignant", "Validation par l'administration avant publication",
      "Moyennes automatiques avec coefficients", "Rang et appréciations (configurables)", "Bulletins PDF", "Historique de chaque modification de note"],
  },
  absences: {
    title: "Absences et retards", step: "Étape 5",
    items: ["Appel numérique par l'enseignant", "Justificatifs", "Statistiques par classe et par élève", "Alertes aux parents"],
  },
  "emplois-du-temps": {
    title: "Emplois du temps", step: "Étape 6",
    items: ["Créneaux par classe, enseignant et salle", "Détection des conflits", "Consultation par les parents et élèves"],
  },
  notifications: {
    title: "Notifications et annonces", step: "Étape 7",
    items: ["Notifications dans l'application et push (Firebase Cloud Messaging)", "Annonces, convocations, réunions",
      "SMS urgents : en attente d'un prestataire SMS agréé (non connecté)"],
  },
  finances: {
    title: "Gestion financière", step: "Étape 8",
    items: ["Frais de scolarité par niveau", "Enregistrement des paiements (espèces, chèque…)", "Reçus PDF, soldes, retards",
      "Wave / Orange Money : en attente d'intégration via un prestataire officiel (aucun paiement simulé)"],
  },
  statistiques: {
    title: "Tableaux de bord et statistiques", step: "Étape 9",
    items: ["Performances par classe", "Absentéisme", "Exports PDF et Excel", "Rapports administratifs"],
  },
  devoirs: {
    title: "Devoirs et exercices", step: "Étapes 4 à 7",
    items: ["Publication de devoirs par l'enseignant", "Consultation par les élèves et parents"],
  },
};
