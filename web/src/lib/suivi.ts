// Élèves à suivre : les raisons viennent de la base (student_alerts), jamais d'un score.
import { note2 } from "./bulletin";

export type Alert = {
  student_id: string; first_name: string; last_name: string; matricule: string; class_id: string; class_name: string;
  absence_days: number; unjustified_days: number; absence_days_before: number; lates: number;
  average: number | null; period: number | null; recent_avg: number | null; previous_avg: number | null;
  class_recent: number | null; class_previous: number | null; reasons: Reason[];
};
export type Reason = "absences" | "baisse" | "moyenne" | "retards";
export type Followup = { id: string; student_id: string; action: string; note: string | null; advice?: string | null; snooze_until: string | null; created_by: string | null; created_name: string | null; created_at: string };
export type Rules = { absence_days: number; lates: number; drop_points: number; low_average: number };

export const DEFAULT_RULES: Rules = { absence_days: 3, lates: 4, drop_points: 3, low_average: 8 };
export const REASON_LABEL: Record<Reason, string> = { absences: "Absences", baisse: "Notes en baisse", moyenne: "Moyenne basse", retards: "Retards" };
export const ACTION_LABEL: Record<string, string> = { appel: "Appel à la famille", rencontre: "Rencontre", message: "Message envoyé", note: "Note interne", cloture: "Classé" };

const s = (n: number) => (n > 1 ? "s" : "");
/** La phrase chiffrée qui explique un signalement. */
export function explain(a: Alert, r: Reason, periodType?: string | null): string {
  if (r === "absences") return `${a.absence_days} jour${s(a.absence_days)} d'absence en 30 jours, dont ${a.unjustified_days} non justifié${s(a.unjustified_days)} (${a.absence_days_before} les 30 jours d'avant).`;
  if (r === "retards") return `${a.lates} retard${s(a.lates)} en 30 jours.`;
  if (r === "moyenne") return `Moyenne du ${periodType === "trimestre" ? "trimestre" : "semestre"} ${a.period} : ${note2(a.average)} sur 20.`;
  return `Moyenne passée de ${note2(a.previous_avg)} à ${note2(a.recent_avg)} sur les 45 derniers jours, dans les mêmes matières (la classe : de ${note2(a.class_previous)} à ${note2(a.class_recent)}).`;
}

export type State = "a_voir" | "en_suivi" | "classe";
/** Dernière action : aucune = à voir ; classé jusqu'à une date = mis de côté, puis de nouveau à voir. */
export function stateOf(last: Followup | undefined, today: string): State {
  if (!last) return "a_voir";
  if (last.action !== "cloture") return "en_suivi";
  return last.snooze_until && last.snooze_until >= today ? "classe" : "a_voir";
}
