// Évaluation des professeurs par les élèves (teacher_survey_list, teacher_survey_results, my_teacher_survey).
export type Phase = "prevue" | "ouverte" | "close" | "annulee";
export type Survey = { id: string; title: string; opens_on: string; closes_on: string; closed_at: string | null; phase: Phase; students: number; respondents: number; answers: number };
export type TeacherResult = {
  teacher_id: string; first_name: string; last_name: string; gender: string | null; subjects: string | null; students: number; answers: number;
  average: number | null; spread: number[] | null; reasons: { stars: number; reason: string }[] | null;
};
export type MyTeacher = { survey_id: string; school_id: string; title: string; closes_on: string; teacher_id: string; first_name: string; last_name: string; gender: string | null; subjects: string; done: boolean };

/** Même seuil que dans la base : en dessous, on pourrait reconnaître un élève. */
export const MIN_ANSWERS = 5;
export const REASON_MIN = 10, REASON_MAX = 500;
export const PHASE_LABEL: Record<Phase, string> = { prevue: "Prévue", ouverte: "Ouverte", close: "Terminée", annulee: "Annulée" };
export const PHASE_TONE = { prevue: "sky", ouverte: "green", close: "slate", annulee: "slate" } as const;
export const teacherName = (t: { first_name: string; last_name: string; gender: string | null }) =>
  `${t.gender === "F" ? "Mme" : t.gender === "M" ? "M." : t.first_name} ${t.last_name.toUpperCase()}`;
export const starsText = (n: number) => `${n.toLocaleString("fr-FR")} sur 5`;
