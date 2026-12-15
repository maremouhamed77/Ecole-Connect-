/** Formule de politesse pour un adulte : « Monsieur Diop », « Madame Ndiaye ». Les élèves gardent leur prénom. */
export function politeName(civility: string | null | undefined, lastName: string | null | undefined): string {
  const t = civility === "Mme" || civility === "F" ? "Madame" : civility === "M" ? "Monsieur" : "";
  const n = (lastName ?? "").trim();
  const nom = n ? n.charAt(0).toUpperCase() + n.slice(1) : "";
  return [t, nom].filter(Boolean).join(" ");
}

/** Nom de famille tiré d'un nom complet « Prénom Nom » (dernier mot). */
export function lastNameOf(fullName: string | null | undefined): string {
  const parts = (fullName ?? "").trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : "";
}

export function hello(civility: string | null | undefined, lastName: string | null | undefined): string {
  const p = politeName(civility, lastName);
  return p ? `Bonjour ${p}` : "Bonjour";
}
