/** Lien de parenté entre un élève et ses parents/tuteurs. « parent » est l'ancienne valeur par défaut : le lien reste à préciser. */
export const RELATIONS = ["père", "mère", "tuteur légal", "tutrice légale", "grand-père", "grand-mère", "oncle", "tante", "frère", "sœur", "beau-père", "belle-mère"];
export const isKnownRelation = (v?: string | null): v is string => !!v && v !== "parent";

/** Lien choisi dans la liste, ou précisé à la main avec « autre ». */
export function readRelation(f: FormData): { value: string } | { fields: Record<string, string> } {
  const v = String(f.get("relationship") ?? "").trim(), other = String(f.get("relationship_other") ?? "").trim().toLowerCase();
  if (RELATIONS.includes(v)) return { value: v };
  if (v !== "autre") return { fields: { relationship: "Précisez le lien de parenté." } };
  if (!/^\p{L}[\p{L}\s'’-]{1,39}$/u.test(other) || other === "parent") return { fields: { relationship_other: "Précisez le lien, en lettres (ex. cousine, parrain)." } };
  return { value: other };
}

/** Façon dont le parent/tuteur a demandé l'identifiant de l'élève. */
export const CHANNELS = ["sur place", "par téléphone", "par écrit"];
