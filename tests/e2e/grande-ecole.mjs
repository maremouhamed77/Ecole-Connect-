// Grande école : au-delà de 1 000 lignes, l'API coupe les réponses. Listes, filtres, export et compteurs doivent rester complets.
// Usage : BASE=http://localhost:3000 node --env-file=web/.env.local tests/e2e/grande-ecole.mjs (base locale uniquement ; crée sa propre école)
import { createRequire } from "node:module";
import { chromium } from "playwright";
const B = process.env.BASE ?? "http://localhost:3000", API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, PWD = "EssaiLocal2026!";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API ?? "")) throw new Error("Base locale uniquement");
const ExcelJS = createRequire(new URL("../../web/package.json", import.meta.url))("exceljs");
const H = { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer: "return=representation" };
const post = async (path, body, method = "POST") => { const r = await fetch(API + path, { method, headers: H, body: JSON.stringify(body) }), x = await r.text(); if (!r.ok) throw new Error(path + " " + x); return x ? JSON.parse(x) : null; };
const add = (table, rows) => post("/rest/v1/" + table, rows);
let ok = 0, ko = 0;
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 3).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };

// 1 080 élèves dans 27 classes, 5 sans classe, et un enseignant qui a saisi 1 200 notes
const run = Date.now().toString(36), day = new Date().toISOString().slice(0, 10), y = new Date().getFullYear();
const [{ id: school_id }] = await add("schools", { name: "Grande école " + run, code: "GE-" + run.toUpperCase(), city: "Dakar", school_type: "lycee", is_demo: true, status: "essai", onboarding_done: true });
const [{ id: academic_year_id }] = await add("academic_years", { school_id, label: `${y}-${y + 1}`, starts_on: `${y}-01-01`, ends_on: `${y + 1}-12-31`, is_current: true });
const [{ id: level_id }] = await add("levels", { school_id, name: "Terminale", sort_order: 1 });
const classes = await add("classes", Array.from({ length: 27 }, (_, i) => ({ school_id, academic_year_id, level_id, name: "Classe " + String(i + 1).padStart(2, "0") })));
const last = classes.find((c) => c.name === "Classe 27").id, first = classes.find((c) => c.name === "Classe 01").id;
const names = Array.from({ length: 1085 }, (_, i) => ({ school_id, first_name: "Awa", last_name: "Nom" + String(i + 1).padStart(4, "0"), gender: "F", birth_date: "2005-01-02" }));
const students = [];
for (let i = 0; i < names.length; i += 500) students.push(...await add("students", names.slice(i, i + 500)));
students.sort((a, b) => a.last_name.localeCompare(b.last_name));
const enr = students.slice(0, 1080).map((s, i) => ({ school_id, academic_year_id, student_id: s.id, class_id: classes.find((c) => c.name === "Classe " + String(Math.floor(i / 40) + 1).padStart(2, "0")).id }));
for (let i = 0; i < enr.length; i += 500) await add("enrollments", enr.slice(i, i + 500));
await add("parents", Array.from({ length: 510 }, (_, i) => ({ school_id, first_name: "Moussa", last_name: "Tuteur" + String(i + 1).padStart(4, "0") })));
const [{ id: subject_id }] = await add("subjects", { school_id, code: "MATH", name: "Mathématiques" });
async function account(role, extra = {}) {
  const email = `ge-${role}-${run}@essai.ecoleconnect.invalid`;
  const u = await post("/auth/v1/admin/users", { email, password: PWD, email_confirm: true, user_metadata: { full_name: "Essai " + role } });
  await add("memberships", { school_id, user_id: u.id, role, active: true, ...extra });
  await post(`/rest/v1/profiles?id=eq.${u.id}`, { legacy_login: true }, "PATCH");
  return { id: u.id, email };
}
const dir = await account("admin", { staff_role: "direction" }), prof = await account("teacher");
const [{ id: teacher_id }] = await add("teachers", { school_id, matricule: "ENS-001", first_name: "Ibra", last_name: "Fall", user_id: prof.id });
await add("class_subjects", { school_id, class_id: first, subject_id, teacher_id, coefficient: 2 });
const evals = await add("evaluations", Array.from({ length: 30 }, (_, i) => ({ school_id, class_id: first, subject_id, teacher_id, title: "Devoir " + (i + 1), eval_date: day, period: 1 })));
const grades = evals.flatMap((e) => students.slice(0, 40).map((s) => ({ evaluation_id: e.id, student_id: s.id, school_id, value: 12, status: "note" })));
for (let i = 0; i < grades.length; i += 600) await add("grades", grades.slice(i, i + 600));

const b = await chromium.launch({ args: ["--no-sandbox"] });
async function login(mail) {
  const p = await (await b.newContext()).newPage(); p.setDefaultTimeout(20000);
  await p.goto(B + "/"); await p.fill("#f-identifier", mail); await p.fill("#f-password", PWD); await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/");
  return p;
}
const read = async (p, path) => { await p.goto(B + path); return p.locator("main").innerText(); };
const a = await login(dir.email);
await t("la dernière classe affiche ses 40 élèves", async () => { for (const c of [first, last]) must(/\b40 élève\(s\)/.test(await read(a, "/admin/eleves?classe=" + c)), "effectif faux"); });
await t("« Sans classe » donne les 5 élèves concernés", async () => must(/\b5 élève\(s\)/.test(await read(a, "/admin/eleves?classe=aucune")), "nombre faux"));
await t("la liste complète montre la classe de chacun", async () => {
  must(/1085 élève\(s\)/.test(await read(a, "/admin/eleves")), "total faux");
  must(!(await a.locator("main table").innerText()).includes("Sans classe"), "page 1 : classe manquante");
  const x = await read(a, "/admin/eleves?page=21"); must(x.includes("Classe 27") && !x.includes("Sans classe\tAucun\nNom1001"), "page 21 : classe manquante");
});
await t("l'export Excel contient les 1 085 élèves, 5 sans classe", async () => {
  const r = await a.request.get(B + "/admin/eleves/export"), w = new ExcelJS.Workbook(); await w.xlsx.load(await r.body());
  let n = 0, none = 0; w.worksheets[0].eachRow((l, i) => { if (i > 1) { n++; if (!l.getCell(9).value) none++; } });
  must(n === 1085 && none === 5, `${n} lignes, ${none} sans classe`);
});
await t("tous les parents/tuteurs sont accessibles, page par page", async () => {
  must((await read(a, "/admin/parents")).includes("Page 1 / 6"), "pages absentes"); must((await read(a, "/admin/parents?page=6")).includes("TUTEUR0510"), "dernier parent absent");
});
await t("le journal passe à la suite", async () => { await read(a, "/admin/journal"); await a.getByRole("link", { name: "Plus ancien →" }).click(); await a.getByText("Page 2", { exact: true }).waitFor(); });
await t("enseignant : aucune évaluation notée n'est marquée « À saisir »", async () => {
  const x = await read(await login(prof.email), "/enseignant/notes"); must(x.includes("Devoir 30"), "évaluations absentes"); must(!x.includes("À saisir"), "faux « À saisir »");
});
await b.close();
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
