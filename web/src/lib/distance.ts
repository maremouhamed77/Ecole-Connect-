/** Outils du module d'enseignement à distance. */
export const TZ = "Africa/Dakar";
export const JOIN_EARLY_MIN = 15;

export type SessionRow = {
  id: string; title: string; starts_at: string; duration_min: number; meeting_url: string; notes: string | null;
  cancelled: boolean; class_id: string; classes?: { name: string } | null; subjects?: { name: string } | null;
  teachers?: { first_name: string; last_name: string } | null;
};
export type WorkRow = {
  id: string; kind: "ressource" | "devoir"; title: string; body: string | null; link_url: string | null; due_at: string | null;
  created_at: string; class_id: string; classes?: { name: string } | null; subjects?: { name: string } | null;
  teachers?: { first_name: string; last_name: string } | null;
  delegate_id?: string | null; delegate?: { first_name: string; last_name: string } | null;
};

/** Lien de visioconférence Jitsi Meet (gratuit, sans compte, fonctionne sur téléphone). */
export function jitsiUrl(schoolCode: string) {
  const a = new Uint32Array(3);
  crypto.getRandomValues(a);
  const id = Array.from(a, (x) => x.toString(36)).join("").slice(0, 14);
  return `https://meet.jit.si/EcoleConnect-${schoolCode.replace(/[^A-Za-z0-9]/g, "")}-${id}`;
}

/**
 * Lien d'entrée dans la salle. Pour Jitsi : reste dans le navigateur du téléphone (pas d'application à installer),
 * nom déjà rempli. Les autres liens (Meet, Zoom, Teams…) sont ouverts tels quels.
 */
export function roomLink(url: string, displayName?: string | null) {
  if (!/^https:\/\/meet\.jit\.si\//.test(url)) return url;
  const base = url.split("#")[0];
  const cfg = ["config.disableDeepLinking=true", "config.prejoinConfig.enabled=true"];
  if (displayName) cfg.push(`userInfo.displayName=${encodeURIComponent(JSON.stringify(displayName))}`);
  return `${base}#${cfg.join("&")}`;
}

/** Date + heure saisies (heure de Dakar, UTC+0) en horodatage ISO. */
export function toIso(date: string | null, time: string | null) {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const t = time && /^\d{2}:\d{2}$/.test(time) ? time : "23:59";
  const d = new Date(`${date}T${t}:00Z`);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

export type SessionState = "annule" | "a_venir" | "ouvert" | "en_cours" | "termine";
export function sessionState(s: { starts_at: string; duration_min: number; cancelled: boolean }, now = Date.now()): SessionState {
  if (s.cancelled) return "annule";
  const start = new Date(s.starts_at).getTime(), end = start + s.duration_min * 60000;
  if (now >= end) return "termine";
  if (now >= start) return "en_cours";
  if (now >= start - JOIN_EARLY_MIN * 60000) return "ouvert";
  return "a_venir";
}
export const STATE_LABEL: Record<SessionState, string> = {
  annule: "Annulé", a_venir: "À venir", ouvert: "Ouvre bientôt", en_cours: "En cours", termine: "Terminé",
};
export const STATE_TONE: Record<SessionState, "slate" | "green" | "amber" | "red" | "sky"> = {
  annule: "red", a_venir: "sky", ouvert: "amber", en_cours: "green", termine: "slate",
};

export const fmtWhen = (d: string) =>
  new Date(d).toLocaleString("fr-FR", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
export const fmtShort = (d: string) =>
  new Date(d).toLocaleString("fr-FR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const todayDakar = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

export type WorkStatus = "a_rendre" | "en_retard" | "rendu" | "corrige";
export function workStatus(due: string | null, sub?: { feedback: string | null } | null, now = Date.now()): WorkStatus {
  if (sub?.feedback) return "corrige";
  if (sub) return "rendu";
  return due && new Date(due).getTime() < now ? "en_retard" : "a_rendre";
}
export const WORK_LABEL: Record<WorkStatus, string> = { a_rendre: "À rendre", en_retard: "En retard", rendu: "Rendu", corrige: "Corrigé" };
export const WORK_TONE: Record<WorkStatus, "slate" | "green" | "amber" | "red" | "sky"> = { a_rendre: "sky", en_retard: "red", rendu: "amber", corrige: "green" };

/** Horodatage ISO d’il y a `days` jours (hors rendu pur des composants). */
export const daysAgoIso = (days: number) => new Date(Date.now() - days * 864e5).toISOString();
