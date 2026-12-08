export const fmtDate = (d?: string | null) =>
  d ? new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("fr-FR") : "—";
export const fmtDateTime = (d?: string | null) =>
  d ? new Date(d).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—";
export const fmtXof = (n?: number | null) =>
  n == null ? "Sur devis" : new Intl.NumberFormat("fr-FR").format(n) + " FCFA";
export const fullName = (p: { first_name: string; last_name: string }) => `${p.first_name} ${p.last_name.toUpperCase()}`;

/** Lit un champ texte de formulaire (null si vide). */
export const str = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
};

/** Traduit les erreurs PostgreSQL/Supabase en messages compréhensibles. */
export function humanError(e: { message: string; code?: string } | null | undefined): string {
  if (!e) return "Une erreur est survenue.";
  if (e.code === "23505") return "Cet enregistrement existe déjà (identifiant, matricule ou nom en double).";
  if (e.code === "42501" || /row-level security/i.test(e.message)) return "Vous n'avez pas les droits pour cette action.";
  if (e.code === "23503") return "Cet élément est utilisé ailleurs et ne peut pas être supprimé. Archivez-le plutôt.";
  if (e.code === "23514") return "Une valeur saisie n'est pas valide.";
  if (e.code === "P0001") return e.message;
  return "Une erreur est survenue : " + e.message;
}

export function tempPassword() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const arr = new Uint32Array(10);
  crypto.getRandomValues(arr);
  return "Ec-" + Array.from(arr, (x) => chars[x % chars.length]).join("");
}

/** Vrai si la date tombe dans les `days` prochains jours (ou est déjà passée). */
export const dueWithin = (d: string | null | undefined, days: number) =>
  !!d && new Date(d).getTime() - Date.now() < days * 864e5;
