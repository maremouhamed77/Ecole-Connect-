/** Tranche d'élèves d'une formule, affichée à la place de « petit / grand établissement ». */
export function studentRange(p: { code: string; max_students: number | null }): string {
  return ({ petit: "1 à 300 élèves", moyen: "301 à 1 000 élèves", grand: "Plus de 1 000 élèves", reseau: "Plusieurs établissements" } as Record<string, string>)[p.code]
    ?? (p.max_students ? `Jusqu'à ${p.max_students.toLocaleString("fr-FR")} élèves` : "Élèves illimités");
}
