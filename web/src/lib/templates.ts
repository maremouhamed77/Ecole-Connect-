// Modèles de départ (système éducatif sénégalais). Tout reste modifiable ensuite.
export const TEMPLATES = {
  lycee: {
    levels: [["Seconde", 1], ["Première", 2], ["Terminale", 3]] as [string, number][],
    series: [["L", "Littéraire (Seconde)"], ["S", "Scientifique (Seconde)"], ["L1", "Littéraire L1"], ["L2", "Littéraire L2"],
      ["S1", "Scientifique S1"], ["S2", "Scientifique S2"], ["S3", "Scientifique S3"]] as [string, string][],
  },
  college: {
    levels: [["6e", 1], ["5e", 2], ["4e", 3], ["3e", 4]] as [string, number][],
    series: [] as [string, string][],
  },
  superieur: {
    levels: [["Licence 1", 1], ["Licence 2", 2], ["Licence 3", 3], ["Master 1", 4], ["Master 2", 5]] as [string, number][],
    series: [] as [string, string][],
  },
  formation_pro: {
    levels: [["1re année", 1], ["2e année", 2], ["3e année", 3]] as [string, number][],
    series: [] as [string, string][],
  },
};
export type TemplateKey = keyof typeof TEMPLATES;
export const TEMPLATE_LABEL: Record<TemplateKey, string> = {
  college: "Collège (6e à 3e)", lycee: "Lycée (Seconde à Terminale, séries L et S)",
  superieur: "Supérieur (Licence 1 à Master 2)", formation_pro: "Formation professionnelle (1re à 3e année)",
};
export const isTemplate = (x: unknown): x is TemplateKey => typeof x === "string" && Object.hasOwn(TEMPLATES, x);

/** Année scolaire d'une date : octobre à juillet, la suivante est proposée dès août. */
export function schoolYear(d = new Date()) {
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return { label: `${y}-${y + 1}`, starts_on: `${y}-10-01`, ends_on: `${y + 1}-07-31` };
}
export const SUBJECTS: [string, string][] = [
  ["FR", "Français"], ["MATH", "Mathématiques"], ["PC", "Sciences physiques"], ["SVT", "SVT"], ["HG", "Histoire-Géographie"],
  ["ANG", "Anglais"], ["ESP", "Espagnol"], ["PHILO", "Philosophie"], ["EPS", "EPS"], ["EC", "Éducation civique"],
];
// Coefficients indicatifs par série (à ajuster par l'établissement)
export const COEFS: Record<string, Record<string, number>> = {
  "": { FR: 4, MATH: 4, PC: 2, SVT: 2, HG: 3, ANG: 2, ESP: 2, EPS: 1, EC: 1 },
  S: { FR: 3, MATH: 4, PC: 4, SVT: 4, HG: 2, ANG: 2, ESP: 2, EPS: 1 },
  L: { FR: 4, MATH: 2, PC: 2, SVT: 2, HG: 3, ANG: 3, ESP: 3, EPS: 1 },
  L1: { FR: 5, MATH: 2, SVT: 2, HG: 4, ANG: 4, PHILO: 5, ESP: 4, EPS: 1 },
  L2: { FR: 5, MATH: 2, SVT: 2, HG: 4, ANG: 4, PHILO: 5, ESP: 3, EPS: 1 },
  S1: { FR: 3, MATH: 6, PC: 6, SVT: 2, HG: 2, ANG: 2, PHILO: 2, EPS: 1 },
  S2: { FR: 3, MATH: 5, PC: 6, SVT: 6, HG: 2, ANG: 2, PHILO: 2, EPS: 1 },
  S3: { FR: 3, MATH: 6, PC: 6, SVT: 2, HG: 2, ANG: 2, PHILO: 2, EPS: 1 },
};
export const ONBOARDING_STEPS = [
  "Informations de l'établissement", "Logo et identité visuelle", "Année scolaire", "Niveaux et séries", "Classes",
  "Matières et coefficients", "Enseignants", "Importation des élèves", "Utilisateurs et accès", "Finalisation",
];
