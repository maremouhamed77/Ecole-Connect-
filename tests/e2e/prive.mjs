// Site privé : sans connexion on ne voit que la page de connexion ; numéro d'identifiant partout ; pas de parents après le bac.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node prive.mjs (données de démonstration + UNIPRO, base locale)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-prive", PWD = "Demo2026!", D = "@demo.ecoleconnect.test";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function open(mobile = false) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 800 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => errs.push(e.message));
  return p;
}
async function login(p, id, from = "/") {
  await p.goto(B + from); await p.fill("#f-identifier", id); await p.fill("#f-password", PWD);
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(|connexion|espace)$/.test(u.pathname));
}
const shot = (p, n, full = false) => p.screenshot({ path: `${out}/${n}.png`, fullPage: full });
const text = (p) => p.locator("body").innerText();
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const LEAK = /fonctionnalit|tarif|démo|bulletin|absence|emploi du temps|devoir|note[s ]|FCFA|parent|enseignant/i;

for (const mobile of [false, true]) await t(`accueil ${mobile ? "téléphone" : "ordinateur"} : identifiant, mot de passe, photos, rien sur le contenu`, async () => {
  const p = await open(mobile); await p.goto(B + "/");
  must(await p.locator("#f-identifier").isVisible() && await p.locator("#f-password").isVisible(), "champs absents");
  const img = await p.locator("[aria-roledescription=carrousel]").boundingBox(), f = await p.locator("form").boundingBox();
  must(mobile ? img.y + img.height <= f.y : img.x === 0 && img.x + img.width <= f.x, "photos mal placées");
  const html = await p.content(), seen = await text(p);
  must(!LEAK.test(seen), "texte révélateur : " + seen.match(LEAK)?.[0]);
  must(!LEAK.test(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")), "page révélatrice");
  must(!LEAK.test((html.match(/<script>self\.__next_f[\s\S]*?<\/script>/g) ?? []).join("")), "données révélatrices dans la page");
  must(/noindex/.test(html), "page référencée"); must(await fits(p), "débordement horizontal");
  await shot(p, mobile ? "connexion-telephone" : "connexion-ordinateur");
});
await t("toutes les autres adresses renvoient à la connexion", async () => {
  const c = await b.newContext(); const list = ["/presentation", "/fonctionnalites", "/fonctionnalites/notes", "/pour-qui", "/pour-qui/parents", "/tarifs", "/demo", "/services", "/securite", "/a-propos", "/contact", "/espaces", "/espaces/parent", "/inscription", "/inscription/ecole", "/admin", "/eleve", "/parent", "/super-admin", "/bienvenue", "/site/parent.jpg", "/site/tour/parent-accueil.jpg", "/page-inconnue"];
  for (const u of list) { const r = await c.request.get(B + u); must(["/", "/connexion"].includes(new URL(r.url()).pathname), `${u} ouvre ${r.url()}`); }
  for (const u of ["/mot-de-passe-oublie", "/activation", "/manifest.webmanifest"]) { const r = await c.request.get(B + u); must(r.ok() && r.url() === B + u, `${u} devrait rester ouvert`); const s = (await r.text()).replace(/<script[\s\S]*?<\/script>/g, ""); must(!LEAK.test(s), `${u} révèle : ${s.match(LEAK)?.[0]}`); }
});
await t("un compte d'école n'ouvre pas la présentation commerciale", async () => {
  const p = await open(); await login(p, "parent.diop" + D); await p.goto(B + "/tarifs"); must(new URL(p.url()).pathname === "/parent", p.url());
});
let no;
await t("mauvais mot de passe refusé, puis entrée avec le numéro de l'élève", async () => {
  const a = await open(); await login(a, "eleve.awa" + D); await a.goto(B + "/profil");
  no = (await text(a)).match(/Numéro d'identifiant : (\S+)/)?.[1]; must(no, "numéro absent du profil");
  const p = await open(); await p.goto(B + "/"); await p.fill("#f-identifier", no); await p.fill("#f-password", "faux"); await p.click("button[type=submit]");
  await p.waitForSelector("text=Identifiant ou mot de passe incorrect"); must(await p.inputValue("#f-identifier") === no, "saisie effacée");
  await p.fill("#f-password", PWD); await p.click("button[type=submit]"); await p.waitForURL(/\/eleve$/);
});
for (const mobile of [false, true]) await t(`numéro visible sur chaque page de l'élève (${mobile ? "téléphone" : "ordinateur"})`, async () => {
  const p = await open(mobile); await login(p, no.toLowerCase(), "/connexion");
  for (const u of ["", "/notes", "/bulletins", "/emploi-du-temps", "/travail-a-distance", "/cours-en-ligne", "/vie-scolaire", "/informations"]) {
    await p.goto(B + "/eleve" + u); must(await p.getByText(no).filter({ visible: true }).count() > 0, "absent de /eleve" + u); must(await fits(p), "débordement /eleve" + u);
  }
  await p.goto(B + "/eleve/travail-a-distance"); must((await text(p)).includes(`Copie de Awa DIOP · N° ${no}`), "numéro absent de la copie"); await shot(p, `devoirs-${mobile ? "telephone" : "ordinateur"}`);
});
await t("numéro visible chez le parent, l'enseignant et l'administration", async () => {
  const [pa, pr, ad] = await Promise.all([open(true), open(), open()]);
  await Promise.all([login(pa, "parent.diop"), login(pr, "prof.maths"), login(ad, "proviseur" + D)]);
  for (const u of ["", "/notes", "/bulletins", "/travail-a-distance", "/vie-scolaire", "/finances"]) { await pa.goto(B + "/parent" + u); must(/N° \S+-\d/.test(await text(pa)), "/parent" + u); must(await fits(pa), "débordement /parent" + u); }
  await shot(pa, "parent-telephone");
  for (const u of ["/appel", "/bulletins"]) { await pr.goto(B + "/enseignant" + u); must(/N° \S+-\d/.test(await text(pr)), "/enseignant" + u); }
  await pr.goto(B + "/enseignant/notes"); await pr.locator("main a[href^='/enseignant/notes/']").first().click(); await pr.waitForURL(/notes\/[0-9a-f-]{36}/); must(/N° \S+-\d/.test(await text(pr)), "saisie des notes"); await shot(pr, "saisie-notes");
  await pr.goto(B + "/enseignant/travail-a-distance"); await pr.locator("main a[href^='/enseignant/travail-a-distance/']").first().click(); await pr.waitForURL(/distance\/[0-9a-f-]{36}/); must(/N° \S+-\d/.test(await text(pr)), "copies rendues"); await shot(pr, "copies-rendues");
  for (const u of ["/bulletins", "/parents", "/absences?filtre=toutes"]) { await ad.goto(B + "/admin" + u); must(/N° \S+-\d/.test(await text(ad)), "/admin" + u); }
  must(await ad.locator("aside a[href='/admin/parents']").count() === 1, "au lycée, le menu Parents doit rester");
});
await t("université : aucun espace ni mention de parent", async () => {
  const [ad, pr, et] = await Promise.all([open(), open(), open(true)]);
  await Promise.all([login(ad, "unipro.direction"), login(pr, "unipro.enseignant"), login(et, "unipro.etudiant")]);
  const none = async (p, u) => { await p.goto(B + u); const s = await text(p); must(!/parent|famille|tuteur/i.test(s), `${u} : ${s.match(/.*(parent|famille|tuteur).*/i)?.[0]}`); };
  await ad.goto(B + "/admin/parents"); must(new URL(ad.url()).pathname === "/admin", "page Parents ouverte");
  await ad.goto(B + "/admin/eleves"); const st = await ad.locator("main table a[href^='/admin/eleves/']").first().getAttribute("href");
  for (const u of ["", "/acces", "/bulletins", "/absences", "/communication", "/messages", "/finances", "/emplois-du-temps", "/classes", "/configuration?etape=9"]) await none(ad, "/admin" + u);
  await none(ad, st); await shot(ad, "fiche-etudiant");
  for (const u of ["", "/appel", "/notes", "/bulletins", "/messages"]) await none(pr, "/enseignant" + u);
  for (const u of ["", "/notes", "/vie-scolaire", "/finances", "/messages", "/travail-a-distance", "/informations"]) await none(et, "/eleve" + u);
  await et.goto(B + "/eleve"); await shot(et, "etudiant-telephone");
});
await t("Super Admin : la présentation reste consultable depuis le menu", async () => {
  const p = await open(); await login(p, "superadmin" + D); await p.click("aside a[href='/presentation']"); await p.waitForURL(/presentation$/);
  for (const u of ["/fonctionnalites", "/pour-qui/parents", "/tarifs", "/demo", "/services", "/securite", "/a-propos", "/contact"]) { const r = await p.goto(B + u); must(r.ok() && new URL(p.url()).pathname === u, u); }
  const dead = await p.context().request.get(B + "/site/parent.jpg"); must(/image/.test(dead.headers()["content-type"]), "captures fermées au Super Admin");
  await p.goto(B + "/presentation"); must(await p.locator("a[href^='/espaces'], a[href^='/inscription'], a[href='/connexion']").count() === 0, "ancien lien");
});
await b.close();
if (errs.length) console.log("Erreurs navigateur :", [...new Set(errs)]);
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko || errs.length ? 1 : 0);
