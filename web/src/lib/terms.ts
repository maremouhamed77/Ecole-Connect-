/**
 * Établissements après le bac : les étudiants gèrent eux-mêmes leurs absences, leurs frais et leurs échanges.
 * Il n'y a donc pas d'espace parent (même règle en base : has_role et my_schools ignorent le rôle parent).
 */
export const isAdultSchool = (schoolType?: string | null) => schoolType === "superieur" || schoolType === "formation_pro";

// Phrases qui citent les parents, sans objet après le bac. L'ordre compte : des plus longues aux plus courtes.
const NO_PARENT: [RegExp, string][] = [
  [/, parents\/tuteurs et élèves/g, " et élèves"], [/élèves, parents\/tuteurs et/g, "élèves et"],
  [/Élèves et parents\/tuteurs/g, "Élèves"], [/élèves et parents\/tuteurs/g, "élèves"], [/Parents\/Tuteurs et élèves/g, "Élèves"],
  [/ et les parents\/tuteurs/g, ""], [/ et parents\/tuteurs/g, ""], [/parents-professeurs/g, "de rentrée"],
  [/les familles sont informées/g, "les élèves sont informés"], [/Les familles/g, "Les élèves"],
  [/Motif de la famille/g, "Motif de l'élève"], [/par la famille/g, "par l'élève"], [/Familles/g, "Élèves"], [/familles/g, "élèves"],
];

/** Vocabulaire adapté au type d'établissement (« étudiant » et pas de parents après le bac). */
export function adapt(text: string, schoolType?: string | null): string {
  if (!isAdultSchool(schoolType)) return text;
  return NO_PARENT.reduce((t, [a, b]) => t.replace(a, b), text)
    .replace(/Élèves/g, "Étudiants").replace(/élèves/g, "étudiants")
    .replace(/Élève/g, "Étudiant").replace(/élève/g, "étudiant");
}
