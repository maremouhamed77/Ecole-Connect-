// Codes de matière (lib/matieres.ts), sans base de données.
// Usage : node scripts/test-matieres.mjs   (Node 22.18 ou plus récent)
const { subjectCode, normName, CODE_RE } = await import("../src/lib/matieres.ts");
const { SUBJECTS } = await import("../src/lib/templates.ts");
let ok = 0, ko = 0;
const t = (n, c, info = "") => { if (c) { ok++; console.log("  ✓", n); } else { ko++; console.log("  ✗ ÉCHEC :", n, JSON.stringify(info)); } };
const is = (name, want, taken = []) => { const got = subjectCode(name, taken); t(`${name} → ${want}`, got === want, got); };

for (const [code, name] of SUBJECTS) is(name, code);
is("mathematiques", "MATH"); is("Physique-Chimie", "PC"); is("Droit civil", "DROCIV"); is("Couture", "COUTU");
is("Droit des affaires internationales", "DAI"); is("Économie d'entreprise", "ECOENT"); is("Mathématiques 2", "MATH2");
is("Mathématiques", "MATH2", ["MATH"]); is("Mathématiques", "MATH3", ["math", "MATH2"]); is("Mathématiques 2", "MATH2-2", ["MATH2"]);
is("رياضيات", "MAT"); is("2", "MAT2");
t("accents et ponctuation ignorés", normName("  Histoire - Géographie ") === normName("histoire géographie"));
const all = []; for (const n of ["Œuvres et arts plastiques contemporains du Sahel", "a", "---", "Très long nom de matière avec beaucoup de mots", ...Array(120).fill("Chimie"), ...Array(30).fill("Chimie 12")]) all.push(subjectCode(n, all));
t("codes toujours valides et tous différents", all.every((c) => CODE_RE.test(c)) && new Set(all).size === all.length, all);
console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
