import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
const B = "http://localhost:3000", out = "/home/user/e2e/distance";
import { mkdirSync } from "node:fs"; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n")[0]); } };
async function ctx(id, mobile = false) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: 1440, height: 900 } });
  await c.route(/meet\.jit\.si/, (r) => r.fulfill({ status: 200, body: "<html><body>Salle Jitsi (simulée pour le test)</body></html>", contentType: "text/html" }));
  const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(B + espace(id)); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); return p;
}
const D = "demo.ecoleconnect.test";
const prof = await ctx(`prof.maths@${D}`);
const stamp = Date.now().toString(36);
await t("enseignant : programmer un cours en ligne (salle Jitsi automatique)", async () => {
  await prof.goto(B + "/enseignant/cours-en-ligne");
  const opt = await prof.$eval("#f-class_subject option:not([disabled])", (o) => o.value);
  await prof.selectOption("#f-class_subject", opt);
  await prof.fill("#f-title", "Cours test " + stamp);
  await prof.fill("#f-time", "23:30");
  await prof.click("button:has-text('Programmer le cours')");
  await prof.waitForSelector("text=Cours programmé");
  await prof.waitForSelector(`text=Cours test ${stamp}`);
});
await t("enseignant : lien invalide refusé", async () => {
  await prof.selectOption("#f-link_mode", "manuel"); await prof.fill("#f-title", "Lien faux"); await prof.fill("#f-time", "23:45");
  await prof.selectOption("#f-class_subject", await prof.$eval("#f-class_subject option:not([disabled])", (o) => o.value));
  await prof.fill("#f-meeting_url", "pas un lien"); await prof.click("button:has-text('Programmer le cours')");
  await prof.waitForSelector("text=Collez le lien complet");
});
await prof.screenshot({ path: `${out}/01-enseignant-cours-en-ligne.jpg`, quality: 80, fullPage: true });
await t("enseignant : publier un devoir", async () => {
  await prof.goto(B + "/enseignant/travail-a-distance");
  await prof.selectOption("#f-class_subject", await prof.$$eval("#f-class_subject option", (os) => os.find((o) => o.textContent.startsWith("Tle S2")).value));
  await prof.fill("#f-title", "Devoir test " + stamp); await prof.fill("#f-body", "Faites l'exercice 7.");
  const d = new Date(Date.now() + 2 * 864e5).toISOString().slice(0, 10); await prof.fill("#f-due_date", d);
  await prof.click("button:has-text('Publier')"); await prof.waitForSelector("text=Devoir publié");
  await prof.waitForSelector(`text=Devoir test ${stamp}`);
});
await prof.screenshot({ path: `${out}/02-enseignant-travail.jpg`, quality: 80, fullPage: true });

const awa = await ctx(`eleve.awa@${D}`, true);
await t("élève : voit le cours en direct et le rejoint (présence enregistrée)", async () => {
  await awa.goto(B + "/eleve/cours-en-ligne");
  await awa.waitForSelector("text=Révisions : suites numériques");
  await awa.screenshot({ path: `${out}/03-eleve-cours-en-ligne-mobile.jpg`, quality: 80, fullPage: true });
  const href = await awa.getAttribute("a:has-text('Rejoindre le cours')", "href");
  const r = await awa.request.get(B + href, { maxRedirects: 0 });
  const loc = r.headers()["location"] ?? "";
  if (r.status() < 300 || r.status() >= 400 || !/^https:\/\/meet\.jit\.si\//.test(loc)) throw new Error(`redirection inattendue ${r.status()} ${loc}`);
});
await t("élève : rend son devoir", async () => {
  await awa.goto(B + "/eleve/travail-a-distance");
  const card = awa.locator(`li:has-text("Devoir test ${stamp}")`);
  await card.locator("textarea").fill("Voici ma réponse à l'exercice 7.");
  await card.locator("button:has-text('Rendre mon travail')").click();
  await awa.waitForSelector("text=Travail rendu");
  await awa.screenshot({ path: `${out}/04-eleve-travail-mobile.jpg`, quality: 80, fullPage: true });
});
await t("enseignant : voit la présence et corrige le travail", async () => {
  await prof.goto(B + "/enseignant/travail-a-distance");
  await prof.click(`a:has-text("Devoir test ${stamp}")`);
  await prof.waitForSelector("text=Voici ma réponse");
  const card = prof.locator('li:has-text("Voici ma réponse")');
  await card.locator("textarea").fill("Très bien, continuez ainsi.");
  await card.locator("button:has-text('Envoyer')").click();
  await prof.waitForSelector("text=Appréciation envoyée");
  await prof.screenshot({ path: `${out}/05-enseignant-correction.jpg`, quality: 80, fullPage: true });
});
await t("élève : voit l'appréciation", async () => {
  await awa.goto(B + "/eleve/travail-a-distance"); await awa.waitForSelector("text=Très bien, continuez ainsi.");
});
const par = await ctx(`parent.diop@${D}`, true);
await t("parent : suit cours et devoirs de ses enfants", async () => {
  await par.goto(B + "/parent/cours-en-ligne"); await par.waitForSelector("text=Présence en ligne sur 14 jours");
  await par.screenshot({ path: `${out}/06-parent-cours-mobile.jpg`, quality: 80, fullPage: true });
  await par.goto(B + "/parent/travail-a-distance"); await par.waitForSelector("text=Corrigé");
});
const adm = await ctx(`proviseur@${D}`);
await t("administration : vue d'ensemble des cours et devoirs", async () => {
  await adm.goto(B + "/admin/cours-en-ligne"); await adm.waitForSelector("text=Présence en ligne (7 j)");
  await adm.screenshot({ path: `${out}/07-admin-cours-en-ligne.jpg`, quality: 80, fullPage: true });
  await adm.goto(B + "/admin/travail-a-distance"); await adm.waitForSelector("text=Travaux rendus");
});
await t("administration : annule un cours", async () => {
  await adm.goto(B + "/admin/cours-en-ligne");
  const card = adm.locator(`li:has-text("Cours test ${stamp}")`);
  await card.locator("button:has-text('Annuler')").first().click();
  await card.locator("button:has-text(\"Confirmer l'annulation\")").click();
  await adm.waitForSelector(`li:has-text("Cours test ${stamp}") >> text=Annulé`);
});
const other = await ctx(`admin2@${D}`);
await t("autre établissement : page vide", async () => {
  await other.goto(B + "/admin/cours-en-ligne"); await other.waitForSelector("text=Aucun cours.");
  if (await other.locator("text=Révisions : suites").count()) throw new Error("fuite de données");
});
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`); console.log("Erreurs navigateur :", errs.length ? errs : "aucune");
await b.close();
