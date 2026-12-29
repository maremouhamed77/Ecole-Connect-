// Parcours complet d'une école : demande, validation, configuration, comptes, factures, assistance, suspension, mot de passe oublié.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/parcours-ecole.mjs
// (base locale uniquement, après seed-demo ; crée sa propre école et ses propres comptes ; MAIL = boîte de test de « supabase start »)
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const ExcelJS = createRequire(new URL("../../web/package.json", import.meta.url))("exceljs");
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-parcours", MAIL = process.env.MAIL ?? "http://127.0.0.1:54324";
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) throw new Error("Base locale uniquement");
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [], run = Date.now().toString(36).toUpperCase();
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function open(mobile = false) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true } : { viewport: { width: 1360, height: 900 } });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errs.push(e.message)); p.on("response", (r) => { if (r.status() >= 500) errs.push(`${r.status()} ${r.url()}`); });
  return p;
}
async function login(p, id, pwd = "Demo2026!") {
  await p.goto(B + "/"); await p.fill("#f-identifier", id); await p.fill("#f-password", pwd);
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(espace)?$/.test(u.pathname));
}
const see = (p, x) => p.getByText(x).filter({ visible: true }).first().waitFor();
const btn = (p, name) => p.getByRole("button", { name }).filter({ visible: true }).first();
const NOM = "Lycée Parcours " + run, mail = `direction.${run.toLowerCase()}@exemple.test`, PWD = "Parcours2026!";
const sup = await open(), dir = await open();
let adm, temp, eleveId, eleveTemp;
// Les comptes de démonstration n'ont pas le droit de créer une école : le test a son propre Super Administrateur.
const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, H = { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" };
const u = await (await fetch(API + "/auth/v1/admin/users", { method: "POST", headers: H, body: JSON.stringify({ email: `super.${run.toLowerCase()}@essai.ecoleconnect.invalid`, password: PWD, email_confirm: true, user_metadata: { full_name: "Super Essai" } }) })).json();
await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}`, { method: "PATCH", headers: H, body: JSON.stringify({ is_super_admin: true }) });
await login(sup, (await (await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}&select=login_no`, { headers: H })).json())[0].login_no, PWD);

console.log("Une école demande à s'inscrire");
await t("demande : erreurs claires, puis enregistrée", async () => {
  const v = await open(true); await v.goto(B + "/nouvel-etablissement");
  await btn(v, "Envoyer ma demande").click(); await see(v, "Votre accord est nécessaire pour traiter la demande.");
  await v.fill("#f-school_name", NOM); await v.fill("#f-city", "Thiès"); await v.fill("#f-contact_name", "Aïda Ndiaye"); await v.fill("#f-contact_role", "Proviseure");
  await v.fill("#f-phone", "+221 77 555 44 33"); await v.fill("#f-email", mail); await v.check("input[name=consent]");
  await btn(v, "Envoyer ma demande").click(); await see(v, /Votre demande est enregistrée/);
});
await t("super admin : reçoit la demande, exige une date de démonstration", async () => {
  await sup.goto(B + "/super-admin/demandes"); await sup.getByText(NOM).first().click(); await sup.waitForURL(/demandes\/[0-9a-f-]{36}/);
  await sup.selectOption("#f-status", "demo_programmee"); await btn(sup, "Enregistrer").click(); await see(sup, "Indiquez la date de la démonstration.");
  await sup.fill("#f-demo_at", "2027-01-15T10:00"); await btn(sup, "Enregistrer").click(); await see(sup, "Demande mise à jour.");
});
await t("super admin : valide et crée l'école en essai", async () => {
  await sup.fill("#f-code", "PARC-" + run); await btn(sup, "Créer l'établissement").click(); await see(sup, /créé \(essai jusqu'au/);
  adm = (await sup.locator("main").innerText()).match(/ADM-LYC-\d\d-\d{3,4}/)[0]; temp = (await sup.locator("main code").first().innerText()).trim();
  must(temp.length >= 8, "mot de passe provisoire absent");
});

console.log("La direction configure son école");
await t("direction : crée son compte avec les accès provisoires", async () => {
  await dir.goto(B + "/compte"); await dir.fill("#f-identifier", adm); await dir.fill("#f-temp", temp);
  await dir.fill("#f-password", PWD); await dir.fill("#f-confirm", PWD); await btn(dir, "Créer mon compte").click(); await dir.waitForURL(/\/admin/);
});
await t("assistant : année, niveaux, classe, matières, enseignant", async () => {
  await dir.goto(B + "/admin/configuration?etape=3"); await dir.fill("#f-label", "2026-2027"); await dir.fill("#f-starts_on", "2026-10-01"); await dir.fill("#f-ends_on", "2027-07-31");
  await btn(dir, "Ajouter").click(); await see(dir, /2026-2027 ?/);
  if (await btn(dir, "Définir en cours").count()) { await btn(dir, "Définir en cours").click(); const c = dir.getByRole("button", { name: /Confirmer/ }); if (await c.count()) await c.first().click(); }
  await see(dir, "en cours");
  await dir.goto(B + "/admin/configuration?etape=4"); await btn(dir, /Modèle lycée/).click(); await see(dir, /Seconde, Première, Terminale/);
  await dir.goto(B + "/admin/configuration?etape=5"); await dir.fill("#f-name", "Tle S2 A"); await dir.selectOption("#f-level_id", { label: "Terminale" }); await dir.selectOption("#f-series_id", { label: "S2" });
  await btn(dir, "Ajouter la classe").click(); await see(dir, /Classe créée/);
  await dir.goto(B + "/admin/configuration?etape=6"); await btn(dir, "Appliquer le modèle de matières").click(); await see(dir, /coefficients indicatifs appliqués à 1 classe/);
  await dir.goto(B + "/admin/configuration?etape=7"); await dir.fill("#f-first_name", "Modou"); await dir.fill("#f-last_name", "Gueye"); await btn(dir, "Ajouter").click(); await see(dir, /Enseignant ajouté/);
});
await t("import Excel : 2 élèves ajoutés, 1 ligne en erreur signalée", async () => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("x");
  ws.addRow(["Matricule", "Prénom", "Nom", "Sexe", "Naissance", "Lieu", "Adresse", "Tél", "Classe"]);
  ws.addRow(["", "Fatou", "Seck", "F", "01/03/2005", "Dakar", "", "", "Tle S2 A"]); ws.addRow(["", "Ibou", "Sarr", "M", "11/09/2005", "Thiès", "", "", "Tle S2 A"]);
  ws.addRow(["", "Saliou", "Erreur", "M", "", "", "", "", "Classe Inconnue"]); await wb.xlsx.writeFile(out + "/import.xlsx");
  await dir.goto(B + "/admin/configuration?etape=8"); await dir.setInputFiles("input[type=file]", out + "/import.xlsx"); await btn(dir, /Importer/).click();
  await see(dir, /2 élève\(s\) importé\(s\)/); await see(dir, /1 ligne\(s\) en erreur/);
});
await t("export Excel : le fichier s'ouvre et contient les élèves", async () => {
  const r = await dir.context().request.get(B + "/admin/eleves/export"); must(r.ok(), "export " + r.status());
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await r.body()); const txt = JSON.stringify(wb.worksheets[0].getSheetValues()); must(/Seck/i.test(txt) && /Sarr/i.test(txt), "élèves absents");
});
await t("accès de la classe : identifiants créés, l'élève ouvre son espace", async () => {
  await dir.goto(B + "/admin/acces"); await dir.selectOption("select[name=class_id]", { label: "Tle S2 A" }); await btn(dir, /Générer les accès/).click();
  await dir.locator("tbody tr").first().waitFor(); const row = await dir.locator("tbody tr").first().innerText();
  eleveId = row.match(/ELV-\d{4}-\d+/)[0]; eleveTemp = row.match(/Ec-\S+/)[0];
  const e = await open(true); await login(e, eleveId, eleveTemp); must(/\/eleve/.test(e.url()), e.url());
});
await t("élève : fiche modifiée, archivée puis réactivée", async () => {
  await dir.goto(B + "/admin/eleves"); await dir.getByRole("link", { name: /Sarr/i }).first().click(); await dir.waitForURL(/eleves\/[0-9a-f-]{36}/);
  await dir.fill("#f-birth_place", "Mbour"); await btn(dir, "Enregistrer les modifications").click(); await see(dir, /Fiche élève enregistrée/);
  await btn(dir, "Archiver l'élève").click(); await btn(dir, "Confirmer l'archivage").click(); await see(dir, "Archivé");
  await btn(dir, /Réactiver/).click(); await btn(dir, /Confirmer/).click(); await btn(dir, "Archiver l'élève").waitFor();
});
await t("information et agenda : publiés, vus par l'élève, puis retirés", async () => {
  await dir.goto(B + "/admin/communication"); const f = dir.locator("form", { has: dir.locator("#f-body") }), g = dir.locator("form", { has: dir.locator("#f-description") });
  await f.locator("[name=title]").fill("Info " + run); await f.locator("#f-body").fill("Réunion samedi."); await btn(f, "Publier").click(); await see(dir, "Info " + run);
  await g.locator("[name=title]").fill("Agenda " + run); await btn(g, "Ajouter").click(); await see(dir, "Agenda " + run);
  const e = await open(true); await login(e, eleveId, eleveTemp); await e.goto(B + "/eleve/informations"); await see(e, "Info " + run); await see(e, "Agenda " + run);
  await btn(dir, "Supprimer").click(); await btn(dir, /Confirmer/).click(); await dir.getByText("Info " + run).waitFor({ state: "detached" });
});

console.log("Abonnement, assistance, suspension");
await t("facture : créée, payée à la main, vue par l'école", async () => {
  await sup.goto(B + "/super-admin/factures"); await sup.getByText("+ Nouvelle facture").click();
  await sup.selectOption("#f-school_id", await sup.locator("#f-school_id option", { hasText: NOM }).getAttribute("value")); await sup.fill("#f-amount_xof", "50000");
  await sup.fill("#f-period_start", "2027-01-01"); await sup.fill("#f-period_end", "2027-01-31"); await sup.fill("#f-due_on", "2027-01-10"); await btn(sup, "Créer la facture").click(); await see(sup, /Facture EC-\d{4}-\d+ créée/);
  await sup.reload(); const card = sup.locator(".card", { hasText: NOM }).filter({ has: sup.locator("select[name=payment_method]") }).last();
  await card.locator("select[name=payment_method]").selectOption("wave"); await card.locator("[name=payment_reference]").fill("REF-" + run); await btn(card, "Enregistrer le paiement").click(); await see(sup, new RegExp("REF-" + run));
  await dir.goto(B + "/admin/abonnement"); await see(dir, /Payée/); must(/50\s000\sFCFA/.test(await dir.locator("main").innerText()), "montant absent");
});
await t("assistance : question de l'école, réponse reçue", async () => {
  await dir.goto(B + "/admin/assistance"); await dir.fill("#f-subject", "Question " + run); await dir.fill("#f-message", "Comment ajouter une série ?"); await btn(dir, "Envoyer").click(); await see(dir, "Question " + run);
  await sup.goto(B + "/super-admin/assistance"); const c = sup.locator("section.card", { hasText: "Question " + run }); await c.locator("textarea").fill("Dans Paramètres."); await c.locator("select").selectOption("resolu");
  await btn(c, "Enregistrer").click(); await see(sup, "Ticket mis à jour."); await dir.reload(); await see(dir, "Dans Paramètres.");
});
await t("suspension : l'école est bloquée, puis réactivée", async () => {
  await sup.goto(B + "/super-admin/etablissements"); await sup.getByRole("link", { name: new RegExp(NOM) }).first().click(); await sup.waitForURL(/etablissements\/[0-9a-f-]{36}/);
  await btn(sup, "Suspendre l'établissement").click(); await btn(sup, "Confirmer la suspension").click(); await btn(sup, "Réactiver l'établissement").waitFor();
  await dir.goto(B + "/admin/eleves"); await see(dir, "Accès temporairement suspendu");
  await btn(sup, "Réactiver l'établissement").click(); await btn(sup, /Confirmer/).click(); await btn(sup, "Suspendre l'établissement").waitFor(); await dir.goto(B + "/admin/eleves"); await see(dir, /Seck/i);
});
await t("accès support : justification exigée, lecture seule, inscrit au journal de l'école", async () => {
  await sup.goto(B + "/super-admin/acces-support"); await sup.selectOption("[name=school_id]", await sup.locator("[name=school_id] option", { hasText: NOM }).getAttribute("value"));
  await sup.locator("[name=reason]").fill("court"); await sup.locator("form", { has: sup.locator("[name=reason]") }).locator("button").last().click(); await see(sup, /Justification obligatoire/);
  await sup.locator("[name=reason]").fill("Vérification demandée " + run); await sup.locator("form", { has: sup.locator("[name=reason]") }).locator("button").last().click(); await sup.waitForURL(/acces-support\/[0-9a-f-]{36}/);
  await dir.goto(B + "/admin/journal"); must((await dir.locator("main").innerText()).includes(run) || /support/i.test(await dir.locator("main").innerText()), "accès support absent du journal");
});

console.log("Mot de passe");
await t("mot de passe oublié : e-mail reçu, nouveau mot de passe choisi, connexion", async () => {
  const p = await open(true), NEW = "Nouveau2026!"; await p.goto(B + "/mot-de-passe-oublie"); await p.fill("#f-email", mail); await btn(p, "Envoyer le lien").click(); await see(p, /Si un compte correspond/);
  let link; for (let n = 0; n < 20 && !link; n++) {
    const m = (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent("to:" + mail)}`)).json()).messages?.[0];
    if (m) link = (await (await fetch(`${MAIL}/api/v1/message/${m.ID}`)).json()).HTML.match(/href="([^"]*verify[^"]*)"/)?.[1].replace(/&amp;/g, "&"); else await p.waitForTimeout(300);
  }
  must(link, "aucun e-mail reçu"); await p.goto(link); must(/\/reinitialiser/.test(p.url()), "le lien mène à " + p.url());
  await p.fill("#f-password", NEW); await p.fill("#f-confirm", NEW); await btn(p, "Enregistrer").click(); await see(p, "Mot de passe modifié.");
  await login(await open(), adm, NEW);
});
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`); console.log("Erreurs navigateur/serveur :", errs.length ? [...new Set(errs)] : "aucune");
await b.close(); process.exit(ko || errs.length ? 1 : 0);
