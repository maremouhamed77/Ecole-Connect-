// Outils partagés de la vie scolaire : emplois du temps, notes, absences.
import { TZ } from "./distance";

export const WEEKDAYS = ["", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"] as const;

export type Slot = {
  id: string; weekday: number; starts: string; ends: string; room: string | null; class_id: string;
  subjects: { name: string } | null; teachers: { first_name: string; last_name: string } | null; classes?: { name: string } | null;
};
export const SLOT_SELECT = "id, weekday, starts, ends, room, class_id, subjects(name), teachers(first_name, last_name), classes(name)";

export type Evaluation = {
  id: string; title: string; eval_date: string; period: number; out_of: number; coefficient: number; published: boolean;
  class_id: string; subject_id: string; subjects: { name: string } | null; teachers?: { first_name: string; last_name: string } | null;
};
export const EVAL_SELECT = "id, title, eval_date, period, out_of, coefficient, published, class_id, subject_id, subjects(name), teachers(first_name, last_name)";

export type Grade = { evaluation_id: string; student_id: string; value: number | null; status: string; comment: string | null };
export type Stats = { evaluation_id: string; class_avg: number | null; class_min: number | null; class_max: number | null; graded: number };

export const GRADE_STATUS: Record<string, string> = { note: "Note", absent: "Absent", dispense: "Dispensé", non_rendu: "Non rendu" };

export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5).replace(":", "h") : "");
export const teacherShort = (t: { first_name: string; last_name: string } | null | undefined) =>
  t ? `${t.last_name.toUpperCase()} ${t.first_name.charAt(0)}.` : "";

/** Jour de la semaine à Dakar (1 = lundi … 7 = dimanche). */
export function weekdayDakar(d = new Date()) {
  const name = d.toLocaleDateString("en-US", { timeZone: TZ, weekday: "short" });
  return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(name) + 1;
}

export const fmtDay = (d: string) =>
  new Date(d + "T12:00:00Z").toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
export const fmtNum = (n: number | null | undefined, digits = 2) =>
  n === null || n === undefined || Number.isNaN(n) ? "–" : Number(n).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: digits });

/** Note ramenée sur 20. */
export const on20 = (value: number, outOf: number) => (value * 20) / outOf;

export type SubjectAverage = { subjectId: string; subject: string; avg: number | null; classAvg: number | null; count: number; coef: number };

/**
 * Moyennes par matière (sur 20, pondérées par le coefficient de chaque évaluation)
 * et moyenne générale (pondérée par le coefficient de la matière dans la classe).
 * Seules les notes chiffrées comptent : absent, dispensé et non rendu sont exclus.
 */
export function averages(evals: Evaluation[], grades: Grade[], stats: Stats[], subjectCoef: Map<string, number>) {
  const g = new Map(grades.map((x) => [x.evaluation_id, x]));
  const st = new Map(stats.map((x) => [x.evaluation_id, x]));
  const bySubject = new Map<string, { name: string; sum: number; w: number; csum: number; cw: number; count: number }>();
  for (const e of evals) {
    const acc = bySubject.get(e.subject_id) ?? { name: e.subjects?.name ?? "Matière", sum: 0, w: 0, csum: 0, cw: 0, count: 0 };
    const mine = g.get(e.id);
    if (mine?.status === "note" && mine.value !== null) {
      acc.sum += on20(Number(mine.value), Number(e.out_of)) * Number(e.coefficient);
      acc.w += Number(e.coefficient);
      acc.count++;
    }
    const s = st.get(e.id);
    if (s?.class_avg !== null && s?.class_avg !== undefined) {
      acc.csum += on20(Number(s.class_avg), Number(e.out_of)) * Number(e.coefficient);
      acc.cw += Number(e.coefficient);
    }
    bySubject.set(e.subject_id, acc);
  }
  const subjects: SubjectAverage[] = [...bySubject.entries()].map(([subjectId, a]) => ({
    subjectId, subject: a.name, avg: a.w ? a.sum / a.w : null, classAvg: a.cw ? a.csum / a.cw : null, count: a.count,
    coef: subjectCoef.get(subjectId) ?? 1,
  })).sort((a, b) => a.subject.localeCompare(b.subject));
  const withAvg = subjects.filter((s) => s.avg !== null);
  const tw = withAvg.reduce((t, s) => t + s.coef, 0);
  const general = tw ? withAvg.reduce((t, s) => t + s.avg! * s.coef, 0) / tw : null;
  const withClass = subjects.filter((s) => s.classAvg !== null);
  const cw = withClass.reduce((t, s) => t + s.coef, 0);
  const classGeneral = cw ? withClass.reduce((t, s) => t + s.classAvg! * s.coef, 0) / cw : null;
  return { subjects, general, classGeneral };
}

/** Couleur d'une moyenne sur 20 (lisible, avec le chiffre toujours affiché). */
export const avgTone = (v: number | null) =>
  v === null ? "text-slate-400" : v >= 14 ? "text-emerald-700" : v >= 10 ? "text-navy" : "text-red-700";

export const ATT_KIND: Record<string, string> = { absence: "Absence", retard: "Retard" };
export const PERIOD_LABEL = (type: string | null | undefined, p: number) => `${type === "trimestre" ? "Trimestre" : "Semestre"} ${p}`;
