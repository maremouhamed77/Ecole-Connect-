/** Vocabulaire adapté au type d'établissement (« étudiant » dans le supérieur). */
export function adapt(text: string, schoolType?: string | null): string {
  if (schoolType !== "superieur" && schoolType !== "formation_pro") return text;
  return text
    .replace(/Élèves/g, "Étudiants").replace(/élèves/g, "étudiants")
    .replace(/Élève/g, "Étudiant").replace(/élève/g, "étudiant");
}
