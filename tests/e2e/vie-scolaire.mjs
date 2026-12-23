import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = "/home/user/e2e/vie-scolaire";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n")[0]); } };
async function ctx(id, mobile = false) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await c.newPage(); p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  await p.goto(B + espace(id)); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.jpg`, quality: 82, fullPage: true });
const D = "demo.ecoleconnect.test";

// ---------------------------------------------------------------- Parent
const parent = await ctx(`parent.diop@${D}`);
await t("parent : accueil en tableau de bord (emploi du temps, notes, vie scolaire, agenda, informations)", async () => {
  await parent.goto(B + "/parent");
  for (const s of ["Emploi du temps ·", "Dernières notes", "Travail à faire", "Vie scolaire", "Cours en ligne", "Agenda", "Informations de l'établissement"]) await parent.waitForSelector(`h2:has-text("${s}")`);
  await parent.waitForSelector("text=Moyenne générale");
  await parent.waitForSelector("text=absence(s) à justifier");
});
await shot(parent, "01-parent-accueil");
await t("parent : choix de l'enfant (2 enfants)", async () => {
  const links = await parent.$$("nav[aria-label=\"Choisir l'enfant\"] a");
  if (links.length !== 2) throw new Error(`${links.length} enfants`);
  await links[1].click(); await parent.waitForURL(/enfant=/);
  await parent.waitForSelector("text=Scolarité de Moussa");
});
await t("parent : notes par matière avec moyenne de classe", async () => {
  await parent.goto(B + "/parent/notes");
  await parent.waitForSelector("text=Classe : moyenne");
  await parent.waitForSelector("text=Moyenne de la classe");
});
await shot(parent, "02-parent-notes");
await t("parent : tableau des moyennes", async () => {
  await parent.click("text=Moyennes"); await parent.waitForSelector("td:has-text('Moyenne générale')");
});
await shot(parent, "03-parent-moyennes");
await t("parent : emploi du temps de la semaine", async () => {
  await parent.goto(B + "/parent/emploi-du-temps");
  for (const d of ["Lundi", "Mardi", "Vendredi"]) await parent.waitForSelector(`h3:has-text("${d}")`);
});
await shot(parent, "04-parent-emploi-du-temps");
await t("parent : justifier une absence en ligne", async () => {
  await parent.goto(B + "/parent/vie-scolaire");
  await parent.waitForSelector("text=À justifier");
  await parent.fill("input[name=reason]", "Fièvre, certificat médical remis au secrétariat");
  await parent.click("button:has-text('Envoyer le motif')");
  await parent.waitForSelector("text=Motif transmis par la famille");
  await parent.waitForSelector("text=En attente de validation");
});
await shot(parent, "05-parent-vie-scolaire");
await t("parent : informations et agenda", async () => {
  await parent.goto(B + "/parent/informations");
  await parent.waitForSelector("text=Réunion parents-professeurs du premier semestre");
  await parent.waitForSelector("text=Conseil de classe");
});

// ---------------------------------------------------------------- Direction : valider la justification, publier, emploi du temps
const admin = await ctx(`proviseur@${D}`);
await t("direction : valider le motif envoyé par la famille", async () => {
  await admin.goto(B + "/admin/absences");
  await admin.waitForSelector("text=Fièvre, certificat médical");
  await shot(admin, "06-direction-absences");
  const card = admin.locator("li.card", { hasText: "Fièvre, certificat médical" }).first();
  await card.locator("button:has-text('Valider la justification')").click();
  await admin.waitForSelector("text=Fièvre, certificat médical", { state: "detached" });
  await admin.goto(B + "/admin/absences?filtre=toutes");
  await admin.locator("li.card", { hasText: "Fièvre, certificat médical" }).first().locator("text=Justifiée").waitFor();
});
const stamp = Date.now().toString(36);
await t("direction : publier une information pour les familles", async () => {
  await admin.goto(B + "/admin/communication");
  await admin.fill("#f-title >> nth=0", "Info test " + stamp);
  await admin.selectOption("#f-audience", "familles");
  await admin.fill("#f-body", "Message de test.");
  await admin.click("button:has-text('Publier')");
  await admin.waitForSelector(`text=Info test ${stamp}`);
});
await t("direction : ajouter un cours à l'emploi du temps (et refuser un chevauchement)", async () => {
  await admin.goto(B + "/admin/emplois-du-temps");
  const opt = await admin.$eval("#f-subject_id option:not([disabled])", (o) => o.value);
  await admin.selectOption("#f-subject_id", opt); await admin.selectOption("#f-weekday", "6");
  await admin.fill("#f-starts", "08:00"); await admin.fill("#f-ends", "09:00");
  await admin.click("button:has-text('Ajouter')"); await admin.waitForSelector("text=Cours ajouté");
  await admin.selectOption("#f-subject_id", opt); await admin.selectOption("#f-weekday", "6");
  await admin.fill("#f-starts", "08:30"); await admin.fill("#f-ends", "09:30");
  await admin.click("button:has-text('Ajouter')"); await admin.waitForSelector("text=déjà un cours sur ce créneau");
});
await shot(admin, "07-direction-emplois-du-temps");
await t("direction : suivi des notes par classe", async () => {
  await admin.goto(B + "/admin/notes"); await admin.waitForSelector("th:has-text('Moyenne')");
});

// ---------------------------------------------------------------- Enseignant : évaluation + notes + appel
const prof = await ctx(`prof.maths@${D}`);
let evalUrl = "";
await t("enseignant : créer une évaluation puis saisir les notes", async () => {
  await prof.goto(B + "/enseignant/notes");
  const v = await prof.$$eval("#f-class_subject option", (os) => os.find((o) => o.textContent.startsWith("Tle S2")).value);
  await prof.selectOption("#f-class_subject", v);
  await prof.fill("#f-title", "Contrôle test " + stamp);
  await prof.click("button:has-text('Créer et saisir les notes')");
  await prof.waitForURL(/\/enseignant\/notes\/[0-9a-f-]{36}/);
  evalUrl = prof.url();
  const inputs = await prof.$$("input[name^=note_]");
  for (let i = 0; i < inputs.length; i++) await inputs[i].fill(String(8 + (i % 10)) + (i % 3 === 0 ? ",5" : ""));
  await prof.selectOption("select[name^=statut_] >> nth=1", "absent");
  await prof.fill("input[name^=note_] >> nth=1", "");
  await prof.click("button:has-text('Enregistrer les notes')");
  await prof.waitForSelector("text=note(s) enregistrée(s)");
  await prof.waitForSelector("text=Moyenne de la classe");
});
await shot(prof, "08-enseignant-saisie-notes");
await t("enseignant : note au-dessus du barème refusée", async () => {
  await prof.fill("input[name^=note_] >> nth=0", "25");
  await prof.click("button:has-text('Enregistrer les notes')");
  await prof.waitForSelector("text=Note(s) invalide(s)");
});
await t("enseignant : faire l'appel", async () => {
  await prof.goto(B + "/enseignant/appel");
  const radios = await prof.$$("input[type=radio][value=absent]");
  await radios[2].check();
  const late = await prof.$$("input[type=radio][value=retard]");
  await late[3].check();
  await prof.click("button:has-text(\"Valider l'appel\")");
  await prof.waitForSelector("text=Appel enregistré");
});
await shot(prof, "09-enseignant-appel");
await t("enseignant : emploi du temps personnel", async () => {
  await prof.goto(B + "/enseignant/emploi-du-temps"); await prof.waitForSelector("h3:has-text('Lundi')");
});

// ---------------------------------------------------------------- Élève (mobile) + isolement
const eleve = await ctx(`eleve.awa@${D}`, true);
await t("élève (mobile) : accueil et notes", async () => {
  await eleve.goto(B + "/eleve"); await eleve.waitForSelector("text=Dernières notes");
  await shot(eleve, "10-eleve-accueil-mobile");
  await eleve.goto(B + "/eleve/notes"); await eleve.waitForSelector("text=Moyenne générale");
  await shot(eleve, "11-eleve-notes-mobile");
});
await t("élève : la note du contrôle de test est visible", async () => {
  await eleve.goto(B + "/eleve/notes"); await eleve.waitForSelector(`text=Contrôle test ${stamp}`);
});
await t("élève : ne peut pas justifier (réservé aux parents)", async () => {
  await eleve.goto(B + "/eleve/vie-scolaire");
  if (await eleve.$("button:has-text('Envoyer le motif')")) throw new Error("bouton présent");
});
await t("élève : pas d'accès aux pages enseignant", async () => {
  await eleve.goto(B + evalUrl.replace(/^https?:\/\/[^/]+/, ""));
  if (eleve.url().includes("/enseignant/notes/")) throw new Error("accès accordé");
});

console.log(`\n${ok} réussis, ${ko} échoués`);
if (errs.length) console.log("Erreurs navigateur :", [...new Set(errs)].slice(0, 8));
await b.close();
process.exit(ko ? 1 : 0);
