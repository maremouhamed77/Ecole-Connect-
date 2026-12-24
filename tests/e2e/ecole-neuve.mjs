// École créée par le Super Administrateur : aucune page de l'administration ne doit rester sans issue.
// Usage : node --env-file=../../web/.env.local ecole-neuve.mjs (base locale uniquement ; crée ses propres comptes,
// car les comptes de démonstration n'ont pas le droit d'en créer)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-neuve", D = "@essai.ecoleconnect.invalid", PWD = "EssaiLocal2026!";
const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API ?? "")) throw new Error("Base locale uniquement");
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function open(mobile = false) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 800 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => errs.push(e.message));
  return p;
}
async function login(p, id, pwd) {
  await p.goto(B + "/"); await p.fill("#f-identifier", id); await p.fill("#f-password", pwd);
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(|connexion|espace)$/.test(u.pathname));
}
const main = (p) => p.locator("main").innerText();
const run = Date.now().toString(36).toUpperCase();
async function create(sup, code, type) {
  const mail = `chef-${code.toLowerCase()}${D}`;
  await sup.goto(B + "/super-admin/etablissements");
  const f = sup.locator("form", { has: sup.locator("[name=admin_email]") });
  await f.locator("[name=name]").fill("École " + code); await f.locator("[name=code]").fill(code);
  await f.locator("[name=school_type]").selectOption(type);
  await f.locator("[name=admin_name]").fill("Chef Essai"); await f.locator("[name=admin_email]").fill(mail);
  await f.locator("button[type=submit], button:not([type])").last().click();
  await sup.getByText(/créé \(essai/).waitFor();
  const said = await f.innerText(), id = said.match(/ADM-[A-Z]{3}-\d\d-\d{3,4}/)[0];
  return { id, pwd: (await f.locator("code, .font-mono").first().innerText()).trim() };
}
const H = { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" };
const supMail = `super-${run.toLowerCase()}${D}`;
const u = await (await fetch(API + "/auth/v1/admin/users", { method: "POST", headers: H, body: JSON.stringify({ email: supMail, password: PWD, email_confirm: true, user_metadata: { full_name: "Super Essai" } }) })).json();
const up = await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ is_super_admin: true }) });
if (!up.ok) throw new Error("super admin : " + await up.text());
const supId = (await (await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}&select=login_no`, { headers: H })).json())[0].login_no;
const newSup = async () => { const p = await open(); await login(p, supId, PWD); return p; };

await Promise.all([...[["lycee", false, "Seconde", "Seconde A"], ["superieur", true, "Licence 1", "L1 Gestion"], ["autre", false, null, null]].map(([type, mobile, levels, first]) => t(`${type} : préparer l'école puis créer une classe`, async () => {
  const { id, pwd } = await create(await newSup(), `N${type.slice(0, 3).toUpperCase()}-${run}`, type);
  const p = await open(mobile); await login(p, id, pwd);
  // Sans élève, l'accueil et la page de suivi expliquent où s'afficheront les actions conseillées
  await p.goto(B + "/admin"); await p.getByRole("heading", { name: "Actions conseillées" }).waitFor();
  await p.locator('section[aria-labelledby="actions-conseillees"]').getByRole("link", { name: "Voir un exemple" }).click(); await p.waitForURL(/suivi/);
  await p.getByText("Exemple, élève fictif").waitFor(); must(!(await p.getByRole("button", { name: "C'est fait" }).count()), "exemple cliquable");
  await p.screenshot({ path: `${out}/${type}-0-suivi.png`, fullPage: true });
  for (const u of ["notes", "bulletins", "emplois-du-temps", "finances"]) {
    await p.goto(`${B}/admin/${u}`); must(await p.locator('main a[href="/admin/classes"]').filter({ visible: true }).count(), `${u} : aucune issue`);
  }
  await p.goto(B + "/admin/classes");
  must(!(await p.locator("[name=annee]").count()), "liste des années vide affichée");
  await p.screenshot({ path: `${out}/${type}-1-avant.png` });
  if (!levels) {
    await p.getByRole("button", { name: "Créer l'année et les niveaux" }).click(); await p.getByText("Choisissez les niveaux").waitFor();
    await p.selectOption("#f-template", "college");
  }
  await p.getByRole("button", { name: "Créer l'année et les niveaux" }).click();
  await p.locator("#f-level_id").waitFor();
  const opts = await p.locator("#f-level_id option").allInnerTexts(); must(opts.includes(levels ?? "6e"), opts.join());
  must(/\(en cours\)/.test(await p.locator("[name=annee]").innerText()), "année absente");
  must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement horizontal");
  await p.screenshot({ path: `${out}/${type}-2-pret.png` });
  await p.fill("#f-name", first ?? "6e A"); await p.selectOption("#f-level_id", { label: levels ?? "6e" });
  await p.getByRole("button", { name: "Créer la classe" }).click();
  await p.waitForURL(/\/admin\/classes\/[0-9a-f-]{36}/);
  await p.goto(B + "/admin/classes"); must((await main(p)).includes(first ?? "6e A"), "classe absente");
  await p.screenshot({ path: `${out}/${type}-3-classe.png` });
  for (const u of ["notes", "bulletins", "emplois-du-temps", "finances", "eleves", "eleves/nouveau", "matieres", "absences", "acces", "parametres", "configuration"]) {
    const r = await p.goto(`${B}/admin/${u}`); must(r.ok() && !/d.abord/.test(await main(p)), `${u} encore bloquée`);
  }
})),
...[["lycee", false], ["superieur", true]].map(([type, mobile]) => t(`liste vide, le bouton « i » explique l'étape qui manque (${type}, ${mobile ? "téléphone" : "ordinateur"})`, async () => {
  const { id, pwd } = await create(await newSup(), `I${type.slice(0, 3).toUpperCase()}-${run}`, type);
  const p = await open(mobile); await login(p, id, pwd);
  const info = (n) => p.getByRole("button", { name: `${n} : pourquoi la liste est vide` }), fits = async (w) => must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} : débordement`);
  // Fiche élève sans classe : le bouton est là, l'explication s'ouvre, se ferme, et mène à la page Classes
  await p.goto(B + "/admin/eleves/nouveau"); must((await p.locator("#f-class_id").innerText()).trim() === "Aucune classe créée", "liste vide non expliquée");
  await info("Classe (année en cours)").click(); await p.getByText("La classe est facultative ici").waitFor(); await fits("nouvel élève");
  await p.screenshot({ path: `${out}/${type}-i-nouveau.png`, fullPage: true });
  await p.fill("#f-first_name", "Awa"); await p.fill("#f-last_name", "Essai"); await p.locator("main form button[type=submit]").last().click(); await p.waitForURL(/eleves\/[0-9a-f-]{36}/);
  const box = p.locator("section.card", { has: p.getByRole("heading", { name: "Scolarité" }) }), why = box.getByText("Créez d'abord une classe"), i = box.getByRole("button", { name: /pourquoi la liste est vide/ });
  must(!(await why.count()), "explication ouverte d'office");
  await box.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/${type}-i-ferme.png` });
  await i.click(); await why.waitFor(); must(await i.getAttribute("aria-expanded") === "true", "aria-expanded"); await fits("fiche élève");
  await box.scrollIntoViewIfNeeded(); await p.screenshot({ path: `${out}/${type}-i-ouvert.png` });
  await p.evaluate(() => { document.documentElement.dataset.theme = "dark"; }); await p.screenshot({ path: `${out}/${type}-i-sombre.png` }); await p.evaluate(() => { document.documentElement.dataset.theme = "light"; });
  await i.click(); must(!(await why.count()), "ne se referme pas");
  await box.getByRole("button", { name: "Affecter" }).click(); await why.waitFor(); // un envoi sans classe explique aussi
  const sheet = p.url();
  if (type === "lycee") { await info("Parent/Tuteur").click(); await p.getByText("juste à côté").waitFor(); }
  // Mêmes explications ailleurs
  await p.goto(B + "/admin/acces"); await info("Classe").click(); await p.getByText("Créez d'abord une classe").waitFor(); await fits("accès");
  await p.goto(B + "/admin/configuration?etape=5"); await info("Niveau").click(); await p.getByRole("link", { name: "Ouvrir l'étape 4" }).waitFor(); await fits("configuration");
  // On suit le lien, on crée la classe, on revient en arrière : la classe est dans la liste et le bouton a disparu
  await p.goto(sheet); await i.click(); await box.getByRole("link", { name: "Créer une classe" }).click(); await p.waitForURL(/admin\/classes$/);
  await p.getByRole("button", { name: "Créer l'année et les niveaux" }).click(); await p.locator("#f-level_id").waitFor();
  await p.fill("#f-name", "Classe Essai"); await p.selectOption("#f-level_id", { index: 1 }); await p.getByRole("button", { name: "Créer la classe" }).click(); await p.waitForURL(/classes\/[0-9a-f-]{36}/);
  // Fiche d'une classe : matières et enseignants manquants
  await info("Ajouter une matière").click(); await p.getByRole("link", { name: "Ajouter une matière" }).waitFor();
  await info("Enseignant").click(); await p.getByRole("link", { name: "Ajouter un enseignant" }).waitFor(); await fits("classe");
  await p.screenshot({ path: `${out}/${type}-i-classe.png`, fullPage: true });
  await p.goBack(); await p.waitForURL(/admin\/classes$/); await p.goBack(); await p.waitForURL(sheet);
  await box.locator("option", { hasText: "Classe Essai" }).waitFor({ state: "attached" }); must(!(await i.count()), "bouton encore là");
  await box.locator("#f-class_id").selectOption({ label: "Classe Essai" }); await box.getByRole("button", { name: "Affecter" }).click(); await box.getByText("Affectation enregistrée.").waitFor();
})),
t("année ajoutée à la main dans les paramètres : elle devient l'année en cours", async () => {
  const { id, pwd } = await create(await newSup(), `NMAN-${run}`, "lycee");
  const p = await open(); await login(p, id, pwd); await p.goto(B + "/admin/parametres");
  const f = p.locator("form", { has: p.locator("[name=starts_on]") });
  await f.locator("[name=label]").fill("2026-2027"); await f.locator("[name=starts_on]").fill("2026-10-01"); await f.locator("[name=ends_on]").fill("2027-07-31");
  await f.getByRole("button").click(); await p.getByText("en cours", { exact: true }).waitFor();
  await p.goto(B + "/admin/classes"); await p.getByRole("button", { name: "Créer les niveaux" }).click(); await p.locator("#f-level_id").waitFor();
})]);
if (errs.length) { ko++; console.log("  ✗ erreurs JavaScript :", [...new Set(errs)].join(" | ")); }
console.log(`${ok} réussis, ${ko} échecs`); await b.close(); process.exit(ko ? 1 : 0);
