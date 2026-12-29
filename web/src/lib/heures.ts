// Heures des vacataires, telles que calculées par la base (teacher_totals, teacher_lines).
export type Totals = { planned: number; done: number; missed: number; to_check: number; to_come: number; overlap: boolean; rate: number | null; amount: number | null };
export type Line = {
  day: string; starts: string; ends: string; class_id: string; class_name: string; subject_id: string | null; subject: string | null; planned: boolean;
  status: "fait" | "non_fait" | "a_verifier" | "a_venir" | "sans_cours"; source: "appel" | "administration" | null; note: string | null; recorded_at: string | null;
};
export type Statement = { totals: Totals; lines: Line[]; validated_at?: string; validated_name?: string | null };
export type Vacataire = { teacher_id: string; first_name: string; last_name: string; matricule: string | null; phone: string | null; totals: Totals; validated_at: string | null; validated_name: string | null };

export const LINE_STATUS: Record<Line["status"], { label: string; tone: "green" | "red" | "amber" | "slate" | "sky" }> = {
  fait: { label: "Fait", tone: "green" }, non_fait: { label: "Non fait", tone: "red" }, a_verifier: { label: "À vérifier", tone: "amber" },
  a_venir: { label: "À venir", tone: "sky" }, sans_cours: { label: "Jour sans cours", tone: "slate" },
};
/** D'où vient le constat, en clair. */
export const proof = (l: Line) =>
  l.source === "appel" ? (l.status === "a_verifier" ? "Appel fait hors emploi du temps ou un autre jour" : "Appel fait en classe") : l.source === "administration" ? "Constaté par l'administration" : l.status === "a_verifier" ? "Aucun appel" : "";

export const hours = (n: number | null | undefined) => {
  const m = Math.round(Number(n ?? 0) * 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}`;
};
export const MONTH_RE = /^20\d{2}-(0[1-9]|1[0-2])$/;
/** « 2026-12 » valide, sinon le mois en cours. */
export const monthOf = (v: string | undefined, today: string) => (v && MONTH_RE.test(v) ? v : today.slice(0, 7));
export const shiftMonth = (m: string, n: number) => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)) - 1 + n, 1)).toISOString().slice(0, 7);
export const monthLabel = (m: string) => new Date(m + "-01T12:00:00Z").toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
