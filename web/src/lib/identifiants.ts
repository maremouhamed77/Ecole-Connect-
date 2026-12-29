/** Préfixe de l'identifiant : il ouvre directement le bon espace. Les droits, eux, viennent toujours de la base. */
export const PREFIXES: Record<string, { label: string; from: string; to: string }> = {
  ELV: { label: "Espace élève", from: "#0E9F90", to: "#2563EB" },
  ETU: { label: "Espace étudiant", from: "#B45309", to: "#D97706" },
  PAR: { label: "Espace parent/tuteur", from: "#2563EB", to: "#7C5CFF" },
  PROF: { label: "Espace enseignant", from: "#059669", to: "#0E9F90" },
  ADM: { label: "Espace administration", from: "#E11D2E", to: "#EA580C" },
  PLT: { label: "Plateforme", from: "#E11D2E", to: "#2563EB" },
};
/** Reconnaît le préfixe pendant la saisie, avec ou sans tiret, en minuscules ou en majuscules. */
export function prefixOf(value: string) {
  const k = value.toUpperCase().replace(/[^A-Z0-9@]/g, "");
  return k.includes("@") ? undefined : Object.keys(PREFIXES).find((p) => k.startsWith(p));
}

/** Cycle d'études, lettre placée après ETU. */
export const CYCLES: Record<string, string> = { L: "Licence (1er cycle)", M: "Master (2e cycle)", D: "Doctorat (3e cycle)", F: "Formation professionnelle" };
