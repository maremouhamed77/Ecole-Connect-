// Bulletin d'un élève, tel que calculé et figé par la base (fonction bulletin_data).
export type BulletinLine = {
  subject: string; coef: number; avg: number; class_avg: number; min: number; max: number; teacher: string | null; comment: string | null;
};
export type BulletinData = {
  class: string; year: string; period: number; period_type: string; subjects: BulletinLine[];
  general: number | null; coefs: number | null; rank: number | null; ranked: number; class_size: number;
  class_avg: number | null; class_min: number | null; class_max: number | null;
  absences: number; unjustified: number; lates: number; annual: number | null;
};
export type BulletinRow = {
  id: string; student_id: string; class_id: string; period: number; council_comment: string | null; mention: string | null; decision: string | null;
  data: BulletinData | null; published_at: string | null;
};
export const BULLETIN_SELECT = "id, student_id, class_id, period, council_comment, mention, decision, data, published_at";
export const MENTIONS = ["Félicitations", "Tableau d'honneur", "Encouragements", "Avertissement travail", "Avertissement conduite", "Blâme"];
export const ordinal = (n: number) => (n === 1 ? "1er" : `${n}e`);
export const nbPeriods = (type: string | null | undefined) => (type === "trimestre" ? 3 : 2);
export const note2 = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
