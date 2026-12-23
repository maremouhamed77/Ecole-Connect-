// Actions conseillées pour un élève à suivre : des règles simples et lisibles, à partir des chiffres du signalement.
// Aucun score, aucun diagnostic. L'administration décide ; une action faite n'est plus proposée, la suivante prend sa place.
import { note2 } from "./bulletin";
import type { Alert, Followup, Rules } from "./suivi";

export type SubjectRow = { student_id: string; subject: string; teacher: string | null; average: number | null; class_average: number | null; recent_avg: number | null; previous_avg: number | null };
export const ADVICE_KEYS = ["justificatif", "appel", "rencontre", "enseignants", "soutien", "entretien", "rattrapage"] as const;
export type AdviceKey = (typeof ADVICE_KEYS)[number];
/** record : type d'action noté dans le suivi quand on clique « C'est fait ». */
export type Advice = { key: AdviceKey; title: string; why: string; record: "appel" | "rencontre" | "message" | "note" };

/** Conseils pour lesquels un message à la famille est préparé. */
export const WITH_MESSAGE: readonly AdviceKey[] = ["justificatif", "rencontre", "soutien"];
export const MAX_ADVICE = 3;
const MEMORY_DAYS = 60;
const WAIT_DAYS = 7; // on laisse une semaine à un premier contact avant de conseiller une rencontre

const s = (n: number) => (n > 1 ? "s" : "");
const list = (xs: string[]) => xs.join(" et ");
const num = (x: number | null) => (x === null ? NaN : Number(x));

/** Matières où l'élève a le plus baissé (2 points au moins). */
export const dropped = (subjects: SubjectRow[]) => subjects.map((x) => ({ x, d: num(x.previous_avg) - num(x.recent_avg) })).filter((y) => y.d >= 2).sort((a, b) => b.d - a.d).slice(0, 2).map((y) => y.x);
/** Matières les plus faibles de la période, sous 10 sur 20. */
export const weak = (subjects: SubjectRow[]) => subjects.filter((x) => num(x.average) < 10).sort((a, b) => num(a.average) - num(b.average)).slice(0, 2);

/** Ce qui a été fait pour le signalement en cours : depuis le dernier classement, et depuis 60 jours au plus. */
function recentActions(history: Followup[], today: string): Followup[] {
  const from = new Date(Date.parse(today) - MEMORY_DAYS * 864e5).toISOString().slice(0, 10);
  const sorted = [...history].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const closed = sorted.findIndex((f) => f.action === "cloture");
  return (closed < 0 ? sorted : sorted.slice(0, closed)).filter((f) => f.created_at.slice(0, 10) >= from);
}

/** Toutes les actions conseillées, de la plus utile à la moins utile. L'écran montre les trois premières. */
export function advise({ alert: a, subjects, history, rules, today, adult }: { alert: Alert; subjects: SubjectRow[]; history: Followup[]; rules: Rules; today: string; adult: boolean }): Advice[] {
  const has = (r: Alert["reasons"][number]) => a.reasons.includes(r);
  if (!a.reasons.length) return [];
  const past = recentActions(history, today), done = new Set(past.map((f) => f.advice).filter(Boolean));
  const met = past.some((f) => f.action === "rencontre"), contacted = met || past.some((f) => f.action === "appel" || f.action === "message");
  const waited = past.some((f) => (f.action === "appel" || f.action === "message") && Date.parse(today) - Date.parse(f.created_at.slice(0, 10)) >= WAIT_DAYS * 864e5);
  const abs = has("absences"), late = has("retards"), drop = has("baisse"), low = has("moyenne");
  const heavy = (abs && a.absence_days >= 2 * Number(rules.absence_days)) || (late && a.lates >= 2 * Number(rules.lates));
  const mixed = (abs || late) && (drop || low);
  const who = adult ? "l'étudiant" : "la famille";
  const down = dropped(subjects), poor = weak(subjects);
  const out: Advice[] = [];
  const add = (x: Advice) => { if (!done.has(x.key)) out.push(x); };

  const contact = () => {
    if (met) return;
    if (waited || heavy || mixed) add({ key: "rencontre", record: "rencontre", title: adult ? "Recevoir l'étudiant" : "Proposer une rencontre avec la famille",
      why: waited ? "Un premier contact a eu lieu il y a plus d'une semaine et le signalement est toujours là."
        : mixed ? `Les ${abs ? "absences" : "retards"} et les notes demandent votre attention en même temps : mieux vaut en chercher la cause ensemble.`
        : abs ? `${a.absence_days} jours d'absence en 30 jours, c'est au moins le double de votre seuil.` : `${a.lates} retards en 30 jours, c'est au moins le double de votre seuil.` });
    else if (!contacted) add({ key: "appel", record: "appel", title: `Appeler ${who}`,
      why: abs ? (a.absence_days > a.absence_days_before && a.absence_days_before > 0 ? `Les absences augmentent : ${a.absence_days_before} jour${s(a.absence_days_before)}, puis ${a.absence_days}. Un appel permet d'en connaître la cause.` : "Un appel permet de connaître la cause des absences.")
        : late ? "Un appel permet de savoir d'où viennent les retards : trajet, horaires, organisation."
        : adult ? "Un appel permet de faire le point sur ses notes." : "La famille n'a peut-être pas vu les dernières notes." });
  };
  if (abs && a.unjustified_days > 0) add({ key: "justificatif", record: "message", title: `Demander un justificatif à ${who}`,
    why: `${a.unjustified_days} jour${s(a.unjustified_days)} d'absence sans justificatif.` });
  if (abs || late) contact();
  if (drop) add({ key: "enseignants", record: "note", title: down.length ? `Demander l'avis des enseignants (${down.map((x) => x.subject).join(", ")})` : "Demander l'avis de ses enseignants",
    why: down.length ? `Les plus fortes baisses : ${list(down.map((x) => `${x.subject} (de ${note2(x.previous_avg)} à ${note2(x.recent_avg)}${x.teacher ? `, ${x.teacher}` : ""})`))}.` : `Ils voient ${adult ? "l'étudiant" : "l'élève"} en classe et peuvent dire ce qui a changé.` });
  if ((low || drop) && poor.length) add({ key: "soutien", record: "note", title: `Proposer un soutien en ${list(poor.map((x) => x.subject))}`,
    why: `Moyenne${s(poor.length)} de la période : ${list(poor.map((x) => `${note2(x.average)} en ${x.subject} (classe : ${note2(x.class_average)})`))}.` });
  if (!(abs || late)) contact();
  if (!adult && (low || drop || (late && contacted))) add({ key: "entretien", record: "note", title: "Recevoir l'élève pour faire le point",
    why: "Un échange aide à comprendre ce qui le gêne, avant de décider de la suite." });
  if (abs) add({ key: "rattrapage", record: "note", title: "Organiser le rattrapage des cours manqués",
    why: `${a.absence_days} jour${s(a.absence_days)} de cours à rattraper en 30 jours.` });
  return out;
}

/** « d'Awa », « de Moussa » */
const de = (name: string) => (/^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? "d'" : "de ") + name;

export type Draft = { subject: string; body: string };
/** Message préparé pour la famille (ou l'étudiant). Rien ne part sans relecture : il s'ouvre dans « Nouveau message ». */
export function draft(key: string | undefined, a: Alert, subjects: SubjectRow[], adult: boolean, school: string): Draft | null {
  const you = adult, name = a.first_name, end = `\n\nCordialement,\nL'administration, ${school}`;
  if (key === "justificatif" && a.unjustified_days > 0) return { subject: you ? "Vos absences" : `Absences ${de(name)}`,
    body: `Bonjour,\n\nAu cours des 30 derniers jours, nous avons relevé ${a.unjustified_days} jour${s(a.unjustified_days)} d'absence sans justificatif${you ? "" : ` pour ${name}`}.\n\nPouvez-vous nous en indiquer le motif, depuis la page Absences de votre espace ou en répondant à ce message ?${end}` };
  if (key === "rencontre") return { subject: you ? "Proposition de rendez-vous" : `Rendez-vous au sujet de ${name}`,
    body: `Bonjour,\n\nNous souhaitons vous rencontrer pour faire le point ${you ? "sur votre scolarité" : `sur la scolarité ${de(name)}`} et voir comment ${you ? "vous " : "l'"}aider.\n\nQuels jours et quelles heures vous conviennent ?${end}` };
  const poor = weak(subjects);
  if (key === "soutien" && poor.length) return { subject: you ? "Proposition de soutien" : `Proposition de soutien pour ${name}`,
    body: `Bonjour,\n\n${you ? "Vous rencontrez" : `${name} rencontre`} des difficultés en ce moment en ${list(poor.map((x) => x.subject))}. Nous vous proposons un soutien dans ${poor.length > 1 ? "ces matières" : "cette matière"}.\n\nQu'en pensez-vous, et quels moments de la semaine conviendraient ?${end}` };
  return null;
}

/** Élève fictif, pour montrer la page avant les premières notes. Il passe par les mêmes règles que les vrais élèves. */
export const EXAMPLE: { alert: Alert; subjects: SubjectRow[] } = {
  alert: { student_id: "exemple", first_name: "Awa", last_name: "Exemple", matricule: "0000", class_id: "", class_name: "3e A", absence_days: 0, unjustified_days: 0, absence_days_before: 0, lates: 0,
    average: 9.4, period: 1, recent_avg: 8.1, previous_avg: 12.6, class_recent: 11.8, class_previous: 12.1, reasons: ["baisse"] },
  subjects: [{ student_id: "exemple", subject: "Mathématiques", teacher: null, average: 7.5, class_average: 11.2, recent_avg: 6, previous_avg: 12 },
    { student_id: "exemple", subject: "Anglais", teacher: null, average: 11, class_average: 12, recent_avg: 9.5, previous_avg: 13 }],
};
