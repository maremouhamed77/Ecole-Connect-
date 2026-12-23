// Code court d'une matière : attribué automatiquement à partir du nom, toujours modifiable.
// Il représente la matière sur la fiche de l'élève. Test : web/scripts/test-matieres.mjs
export const CODE_RE = /^[A-Z0-9-]{1,12}$/;
export const CODE_HELP = "1 à 12 lettres majuscules, chiffres ou tirets (ex. MATH).";

// Codes d'usage, les mêmes que le modèle de matières (lib/templates.ts)
const USUAL: Record<string, string> = {
  francais: "FR", mathematiques: "MATH", maths: "MATH", "sciences physiques": "PC", "physique chimie": "PC", svt: "SVT",
  "sciences de la vie et de la terre": "SVT", "histoire geographie": "HG", "histoire et geographie": "HG", anglais: "ANG", espagnol: "ESP", philosophie: "PHILO",
  eps: "EPS", "education physique et sportive": "EPS", "education civique": "EC", arabe: "ARABE", allemand: "ALL",
  informatique: "INFO", economie: "ECO", comptabilite: "COMPTA",
};
const SMALL = new Set(["a", "au", "aux", "d", "de", "des", "du", "en", "et", "l", "la", "le", "les", "pour", "sur"]);

/** Nom sans accents, majuscules ni ponctuation : sert aussi à reconnaître une matière déjà créée. */
export const normName = (name: string) =>
  name.replace(/œ/gi, "oe").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** « Mathématiques » → MATH, « Droit civil » → DROCIV, « Mathématiques 2 » → MATH2. Jamais un code déjà pris. */
export function subjectCode(name: string, taken: Iterable<string> = []): string {
  const used = new Set([...taken].map((c) => c.toUpperCase()));
  const [, text, num] = normName(name).match(/^(.*?) ?(\d{0,2})$/)!;
  const words = text.split(" ").filter((w) => w && !SMALL.has(w));
  const base = (USUAL[text]
    ?? (words.length > 2 ? words.map((w) => w[0]).join("").slice(0, 6)
      : words.length === 2 ? words.map((w) => w.slice(0, 3)).join("")
        : (words[0] ?? "").slice(0, 5))).toUpperCase() || "MAT";
  const code = base + num;
  if (!used.has(code)) return code;
  for (let n = 2; ; n++) {
    const next = /\d$/.test(code) ? `${code}-${n}` : code + n;
    if (!used.has(next)) return next;
  }
}
