// Bulletins, messagerie et frais de scolarité : parcours complets dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node modules.mjs (données de démonstration, base locale)
import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-modules";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 3).join(" | ")); } };
async function login(id, mobile = false) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true } : { viewport: { width: 1360, height: 900 } });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  await p.goto(B + espace(id)); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(espace)?$/.test(u.pathname)); return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const must = (c, m) => { if (!c) throw new Error(m); };
async function pdf(p, url, name) {
  const r = await p.context().request.get(B + url);
  const body = await r.body();
  must(r.status() === 200 && body.subarray(0, 5).toString() === "%PDF-", `${url} : ${r.status()}`);
  writeFileSync(`${out}/${name}.pdf`, body);
}
const [admin, prof, parent, eleve] = await Promise.all([login("proviseur"), login("prof.maths"), login("parent.diop", true), login("eleve.awa")]);
const tag = Date.now().toString(36);

console.log("Bulletins");
// Deux élèves s'appellent Awa Diop : le numéro d'identifiant les distingue (il change à chaque remise à zéro)
const awaNo = (await ident("eleve.awa")).replace(/^ELV-\d{4}-/, "");
const pick = async (p) => p.selectOption("#eleve", await p.locator("#eleve option", { hasText: `N° ${awaNo}` }).first().getAttribute("value"));
await t("enseignant : saisit une appréciation", async () => {
  await prof.goto(B + "/enseignant/bulletins");
  const opt = (await prof.$$eval("#cours option", (o) => o.map((x) => [x.value, x.textContent]))).find(([, l]) => l.startsWith("1ère S1"));
  must(opt, "pas de 1ère S1 pour cet enseignant");
  await prof.selectOption("#cours", opt[0]); await prof.click("button:has-text('Afficher')"); await prof.waitForURL(/cours=/);
  await prof.locator("textarea").first().fill("Élève sérieux et appliqué.");
  await shot(prof, "prof-bulletins");
  await prof.click("button:has-text('Enregistrer mes appréciations')"); await prof.waitForSelector("text=1 appréciation(s) enregistrée(s)");
});
let classe;
await t("direction : avis du conseil puis publication", async () => {
  await admin.goto(B + "/admin/bulletins");
  classe = (await admin.$$eval("#classe option", (o) => o.map((x) => [x.value, x.textContent]))).find(([, l]) => l === "2nde S")[0];
  await admin.goto(`${B}/admin/bulletins?classe=${classe}&periode=1`);
  await pdf(admin, `/bulletins/pdf?classe=${classe}&periode=1`, "bulletins-provisoires");
  for (const a of await admin.locator("textarea").all()) await a.fill("Bon semestre dans l'ensemble. Continuez vos efforts.");
  await admin.locator("select[name^=mention_]").first().selectOption("Félicitations");
  await admin.click("button:has-text('Enregistrer le conseil')"); await admin.waitForSelector("text=Conseil de classe enregistré.");
  await shot(admin, "admin-bulletins");
  await admin.click("button:has-text('Publier aux familles')"); await admin.click("button:has-text('Confirmer la publication')");
  await admin.waitForSelector("text=Publiés le"); await shot(admin, "admin-bulletins-publies");
});
await t("parent : lit le bulletin de chaque enfant et télécharge le PDF", async () => {
  await parent.goto(B + "/parent/bulletins"); await parent.waitForSelector("text=Télécharger le PDF"); await shot(parent, "parent-bulletins");
  await pdf(parent, await parent.getAttribute("a:has-text('Télécharger le PDF')", "href"), "bulletin");
  await parent.click("nav[aria-label=\"Choisir l'enfant\"] a:not([aria-current])"); await parent.waitForURL(/enfant=/);
  await parent.waitForSelector("text=Continuez vos efforts");
});
await t("élève : lit son bulletin ; la classe entière lui est refusée", async () => {
  await eleve.goto(B + "/eleve/bulletins"); await eleve.waitForSelector("text=Télécharger le PDF");
  const r = await eleve.context().request.get(`${B}/bulletins/pdf?classe=${classe}&periode=1`); must(r.status() === 403, String(r.status()));
});
await t("direction : rouvre la période", async () => {
  await admin.click("button:has-text('Rouvrir pour corriger')"); await admin.click("button:has-text('Masquer aux familles')"); await admin.waitForSelector("text=Non publiés");
});

console.log("Messagerie");
await t("parent : écrit à l'administration, seul destinataire possible", async () => {
  await parent.goto(B + "/parent/messages"); await parent.waitForSelector("text=Certificat de scolarité"); await shot(parent, "parent-messages");
  await parent.click("a:has-text('Nouveau message')"); await parent.waitForSelector("#eleve");
  await pick(parent); await parent.click("button:has-text('Continuer')"); await parent.waitForSelector("#f-to");
  const opts = await parent.$$eval("#f-to option:not([disabled])", (o) => o.map((x) => x.value)); must(opts.join() === "administration", opts.join());
  await parent.fill("#f-subject", `Rendez-vous ${tag}`); await parent.fill("#f-body", "Bonjour, puis-je vous rencontrer samedi ?");
  await shot(parent, "parent-nouveau-message"); await parent.click("button:has-text('Envoyer')");
  await parent.waitForSelector("text=puis-je vous rencontrer samedi"); must(!(await parent.isVisible("text=Signaler cette conversation")), "signalement proposé au parent");
});
await t("élève du lycée : écrit à son enseignant", async () => {
  await eleve.goto(B + "/eleve/messages/nouveau"); await eleve.waitForSelector("#f-to");
  const v = await eleve.$$eval("#f-to option", (o) => o.find((x) => /NDIAYE/.test(x.textContent))?.value); must(v, "enseignant absent"); await eleve.selectOption("#f-to", v);
  await eleve.fill("#f-subject", `Exercice ${tag}`); await eleve.fill("#f-body", "Bonjour, je bloque sur l'exercice 4."); await shot(eleve, "eleve-nouveau-message");
  await eleve.click("form button:has-text('Envoyer')"); await eleve.waitForSelector("li p:has-text('exercice 4')");
});
await t("enseignant : lit, répond ; aucun parent parmi ses destinataires", async () => {
  await prof.goto(B + "/enseignant/messages"); await prof.waitForSelector("text=1 non lu(s)"); await prof.click(`text=Exercice ${tag}`);
  await prof.waitForSelector("#body"); await prof.fill("#body", "Relisez le théorème, puis essayez."); await prof.click("button:has-text('Envoyer')");
  await prof.waitForSelector("li p:has-text('Relisez le théorème')"); must((await prof.inputValue("#body")) === "", "le champ n'est pas vidé"); await shot(prof, "prof-conversation");
  await prof.goto(B + "/enseignant/messages/nouveau"); await prof.selectOption("#eleve", { index: 1 }); await prof.click("button:has-text('Continuer')"); await prof.waitForURL(/eleve=/);
  const kid = await prof.locator("#f-to option:not([disabled])").allTextContents(); must(kid.length <= 1 && kid.every((x) => x.endsWith("(élève)")), kid.join());
  await prof.click("a:has-text(\"L'administration ou un collègue\")"); await prof.waitForURL(/a=personnel/); await prof.waitForSelector("#f-to"); await shot(prof, "prof-nouveau-message");
  await prof.selectOption("#f-to", "administration"); await prof.fill("#f-subject", `Salle ${tag}`); await prof.fill("#f-body", "Le vidéoprojecteur est en panne."); await prof.click("form button:has-text('Envoyer')");
  await prof.waitForSelector("li p:has-text('vidéoprojecteur')");
});
await t("l'administration ne lit l'échange qu'une fois signalé, puis le referme", async () => {
  await admin.goto(B + "/admin/messages"); await admin.waitForSelector(`text=Rendez-vous ${tag}`); must(await admin.isVisible(`text=Salle ${tag}`), "message de l'enseignant absent"); must(!(await admin.isVisible(`text=Exercice ${tag}`)), "conversation privée visible");
  await eleve.reload(); await eleve.click("summary:has-text('Signaler cette conversation')"); await eleve.fill("#reason", `Essai ${tag}`); await shot(eleve, "eleve-signaler"); await eleve.click("button:has-text(\"Signaler à l'administration\")");
  await eleve.waitForSelector("text=Vous avez signalé cette conversation");
  await admin.reload(); await admin.waitForSelector("text=Conversations signalées"); await shot(admin, "admin-messages"); await admin.click(`text=Exercice ${tag}`);
  await admin.waitForSelector("text=Relisez le théorème"); must(!(await admin.locator("#body").count()), "réponse possible"); await shot(admin, "admin-signalement");
  await admin.click("button:has-text('Marquer comme traité')"); await admin.waitForURL(/\/admin\/messages$/); must(!(await admin.locator(`text=Exercice ${tag}`).count()), "toujours visible");
});
await t("direction : écrit à un parent", async () => {
  await admin.goto(B + "/admin/messages/nouveau"); await pick(admin); await admin.click("button:has-text('Continuer')");
  await admin.waitForSelector("#f-to"); await admin.selectOption("#f-to", await admin.locator("#f-to option[value^='parent:']").first().getAttribute("value")); await admin.fill("#f-subject", "Convocation"); await admin.fill("#f-body", "Merci de passer au secrétariat."); await admin.click("form button:has-text('Envoyer')");
  await admin.waitForSelector("text=Merci de passer au secrétariat.");
});
await t("élève du lycée : pas de finances", async () => {
  await eleve.goto(`${B}/eleve/finances`); must(new URL(eleve.url()).pathname === "/eleve", eleve.url());
});

console.log("Finances");
await t("direction : ajoute trois mensualités de cantine puis les retire", async () => {
  await admin.goto(B + "/admin/finances/frais"); await admin.fill("#f-label", "Cantine"); await admin.fill("#f-amount", "15 000"); await admin.fill("#f-due_on", "2027-01-31"); await admin.fill("#f-times", "3");
  await admin.click("button:has-text('Ajouter')"); await admin.waitForSelector("text=3 échéances ajoutées");
  await admin.waitForSelector("tr:has-text('Cantine 2 sur 3'):has-text('28/02/2027')"); await shot(admin, "admin-frais");
  for (let i = 1; i <= 3; i++) { const r = admin.locator("tr", { hasText: `Cantine ${i} sur 3` }); await r.locator("button").click(); await r.locator("button:has-text('Confirmer')").click(); await r.waitFor({ state: "detached" }); }
});
await t("direction : encaisse, annule, exporte", async () => {
  await admin.goto(B + "/admin/finances"); await admin.waitForSelector("text=Élèves en retard"); await shot(admin, "admin-finances");
  await admin.fill("#q", "Awa Diop"); await admin.click("button:has-text('Afficher')"); await admin.waitForURL(/q=/); await admin.click("a:has-text('DIOP Awa')"); await admin.waitForSelector("#f-amount");
  await admin.fill("#f-amount", "abc"); await admin.click("button:has-text('Enregistrer le paiement')"); await admin.waitForSelector("text=Montant en FCFA obligatoire");
  await admin.fill("#f-amount", "35 000"); await admin.fill("#f-note", `Essai ${tag}`); await admin.click("button:has-text('Enregistrer le paiement')");
  const li = admin.locator("li", { hasText: `Essai ${tag}` }); await li.waitFor(); await shot(admin, "admin-eleve-finances");
  await pdf(admin, await li.locator("a:has-text('Reçu')").getAttribute("href"), "recu");
  await li.locator("summary").click(); await li.locator("input[name=reason]").fill("Erreur de saisie"); await li.locator("button:has-text('Annuler le paiement')").click(); await li.locator("text=Annulé le").waitFor();
  const x = await admin.context().request.get(B + "/admin/finances/export"); must(x.status() === 200 && (await x.body()).length > 2000, "export");
});
await t("parent : échéancier et reçu ; un reçu d'une autre famille est introuvable", async () => {
  await parent.goto(B + "/parent/finances"); await parent.waitForSelector("text=Échéancier"); await shot(parent, "parent-finances");
  await pdf(parent, await parent.locator("a:has-text('Reçu PDF')").last().getAttribute("href"), "recu-parent");
  await admin.goto(B + "/admin/finances"); await admin.locator("tbody a:not(:has-text('DIOP'))").first().click(); const other = await admin.locator("a:has-text('Reçu PDF')").first().getAttribute("href");
  const r = await parent.context().request.get(B + other); must(r.status() === 404, String(r.status()));
});
await t("aucune erreur dans la console", async () => must(!errs.length, errs.slice(0, 3).join(" | ")));
await b.close();
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
