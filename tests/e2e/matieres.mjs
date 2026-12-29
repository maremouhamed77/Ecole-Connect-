// Codes de matière, fiche matière, notes et absences sur la fiche élève, dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/matieres.mjs
// (base locale, données de démonstration fraîches : reset_demo_school())
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-matieres", API = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", K = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!/127\.0\.0\.1|localhost/.test(API)) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const db = async (path) => { const r = await fetch(`${API}/rest/v1/${path}`, { headers: { apikey: K, authorization: "Bearer " + K } }); const j = await r.json(); if (!r.ok) throw new Error(JSON.stringify(j)); return j; };
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function login(id, mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  await p.goto(B); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); return p;
}
const shot = async (p, n, fullPage = true) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png`, fullPage }); };
const [admin, tel, prof] = await Promise.all([login("proviseur"), login("proviseur", true), login("prof.maths")]);

const [school] = await db("schools?code=eq.DEMO-LYC&select=id");
const subjects = await db(`subjects?school_id=eq.${school.id}&select=id,code,name`), math = subjects.find((s) => s.code === "MATH");
// Élève suivi en classe, avec des notes, des absences et des retards
const att = await db(`attendance?school_id=eq.${school.id}&select=id,student_id,kind,justified,day`), graded = await db(`grades?school_id=eq.${school.id}&status=eq.note&select=student_id&limit=1000`);
const pupil = att.map((a) => a.student_id).sort((x, y) => att.filter((a) => a.student_id === y).length - att.filter((a) => a.student_id === x).length).find((id) => graded.some((g) => g.student_id === id));
const [enr] = await db(`enrollments?student_id=eq.${pupil}&status=eq.actif&select=class_id,academic_years!inner(is_current)&academic_years.is_current=eq.true`);
const taught = await db(`class_subjects?class_id=eq.${enr.class_id}&select=subject_id,coefficient`);
const marks = await db(`grades?student_id=eq.${pupil}&select=value,status,evaluations!inner(subject_id,class_id,period,out_of,coefficient,published)&evaluations.published=eq.true&evaluations.class_id=eq.${enr.class_id}`);
const box = (p) => p.locator("#notes"), text = async (l) => (await l.innerText()).replace(/\s+/g, " ");
const mean = (list) => { const n = list.filter((g) => g.status === "note"), w = n.reduce((x, g) => x + +g.evaluations.coefficient, 0); return w ? n.reduce((x, g) => x + (g.value * 20 / g.evaluations.out_of) * g.evaluations.coefficient, 0) / w : null; };
const fr = (v) => (v === null ? "–" : v.toLocaleString("fr-FR", { maximumFractionDigits: 2 }));

await t("fiche élève : toutes les matières de la classe, par leur seul code", async () => {
  await admin.goto(`${B}/admin/eleves/${pupil}`); await box(admin).waitFor();
  const codes = await box(admin).locator("li[data-code]").evaluateAll((l) => l.map((x) => x.dataset.code)), want = taught.map((c) => subjects.find((s) => s.id === c.subject_id).code);
  must(want.length > 3 && want.every((c) => codes.includes(c)), codes + " / " + want);
  const seen = await text(box(admin)); must(!subjects.some((s) => s.name !== s.code && seen.includes(s.name)), "nom complet affiché : " + seen);
  await shot(admin, "1-fiche-eleve");
});
await t("notes et moyenne de chaque matière égales à la base", async () => {
  for (const c of taught) {
    const s = subjects.find((x) => x.id === c.subject_id), mine = marks.filter((g) => g.evaluations.subject_id === s.id), row = await text(box(admin).locator(`li[data-code="${s.code}"]`));
    must(row.includes(fr(mean(mine))), `${s.code} : ${fr(mean(mine))} absent de ${row}`);
    for (const g of mine.filter((x) => x.status === "note")) must(row.includes(fr(+g.value)), `${s.code} : note ${g.value} absente`);
  }
});
await t("moyenne générale pondérée par les coefficients", async () => {
  const l = taught.map((c) => [mean(marks.filter((g) => g.evaluations.subject_id === c.subject_id)), +c.coefficient]).filter(([m]) => m !== null), w = l.reduce((x, [, k]) => x + k, 0);
  const g = fr(l.reduce((x, [m, k]) => x + m * k, 0) / w); must((await text(box(admin))).includes("Moyenne générale " + g), g);
});
await t("détail daté d'une matière, puis choix de la période", async () => {
  await box(admin).locator("details summary").first().click(); must(await box(admin).locator("details[open]").getByText(/coef\./).count(), "détail vide"); await shot(admin, "2-detail-des-notes");
  await box(admin).getByRole("link", { name: /1$/ }).click(); await admin.waitForURL(/periode=1/); await box(admin).locator('a[aria-current=page]', { hasText: "1" }).waitFor();
  const m = mean(marks.filter((g) => g.evaluations.subject_id === math.id && g.evaluations.period === 1)); must((await text(box(admin).locator('li[data-code="MATH"]'))).includes(fr(m)), "MATH période 1 : " + fr(m));
});
await t("absences et retards datés, puis page filtrée sur l'élève", async () => {
  const mine = att.filter((a) => a.student_id === pupil), sec = admin.locator("#absences"); must(await sec.locator("li").count() === mine.length, `${await sec.locator("li").count()} / ${mine.length}`);
  must((await text(sec)).includes(`${mine.filter((a) => a.kind === "absence").length} absence`), "total");
  await sec.getByRole("link", { name: "Traiter ou corriger" }).click(); await admin.waitForURL(/absences\?eleve=/); await admin.getByText("Uniquement").waitFor();
  must(await admin.locator("main ul.space-y-3 > li").count() === mine.length, "filtre");
});
await t("sur téléphone, la fiche ne déborde pas", async () => {
  await tel.goto(`${B}/admin/eleves/${pupil}`); await box(tel).waitFor(); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement");
  await box(tel).scrollIntoViewIfNeeded(); await tel.waitForTimeout(500); await box(tel).screenshot({ path: `${out}/3-notes-telephone.png` });
});
await t("matière ajoutée sans code : code attribué ; doublon refusé", async () => {
  await admin.goto(B + "/admin/matieres"); await shot(admin, "4-matieres"); const add = admin.locator("form").filter({ has: admin.getByRole("button", { name: "Ajouter" }) });
  await add.locator("#f-name").fill("Droit civil"); await add.getByRole("button", { name: "Ajouter" }).click(); await admin.getByText("Droit civil ajoutée avec le code DROCIV.").waitFor();
  await add.locator("#f-name").fill("MATHEMATIQUES"); await add.getByRole("button", { name: "Ajouter" }).click(); await admin.getByText(/Cette matière existe déjà : Mathématiques/).waitFor();
});
await t("fiche matière : professeurs égaux à la base", async () => {
  await admin.locator(`main a[href="/admin/matieres/${math.id}"]`).click(); await admin.getByRole("heading", { name: "Professeurs affectés" }).waitFor();
  const cs = await db(`class_subjects?subject_id=eq.${math.id}&teacher_id=not.is.null&select=teacher_id,classes!inner(academic_years!inner(is_current))&classes.academic_years.is_current=eq.true`), n = new Set(cs.map((c) => c.teacher_id)).size;
  must(n && await admin.locator('section[aria-labelledby="professeurs"] li').count() === n, "professeurs : " + n); await shot(admin, "5-fiche-matiere"); await tel.goto(admin.url()); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement"); await shot(tel, "6-fiche-matiere-telephone");
});
await t("affecter une classe et un professeur depuis la fiche, puis changer le code", async () => {
  await admin.goto(B + "/admin/matieres"); await admin.locator("main ul a").filter({ hasText: "Droit civil" }).click(); await admin.getByText("dans aucune classe cette année").waitFor();
  await admin.getByRole("button", { name: "Ajouter", exact: true }).click(); await admin.getByText("Choisissez une classe.").first().waitFor();
  await admin.selectOption("#f-class_id", enr.class_id); await admin.selectOption("#f-teacher_id", { index: 1 }); await admin.getByRole("button", { name: "Ajouter", exact: true }).click();
  await admin.locator('section[aria-labelledby="professeurs"] li').waitFor();
  await admin.fill("#f-code", "droit"); await admin.locator("form").filter({ has: admin.locator("#f-code") }).getByRole("button", { name: "Enregistrer" }).click(); await admin.getByText("Matière enregistrée, code DROIT.").waitFor();
  await admin.goto(`${B}/admin/eleves/${pupil}`); await box(admin).locator('li[data-code="DROIT"]').getByText("Pas encore de note").waitFor();
});
await t("un enseignant n'ouvre pas ces pages", async () => {
  for (const u of [`/admin/matieres/${math.id}`, `/admin/eleves/${pupil}`]) { await prof.goto(B + u); must(!prof.url().includes("/admin/"), prof.url()); }
});
await t("aucune erreur dans la console", async () => must(!errs.length, errs.slice(0, 3).join(" | ")));
console.log(`\n${ok} réussis, ${ko} échoués`); await b.close(); process.exit(ko ? 1 : 0);
