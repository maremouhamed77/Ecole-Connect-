import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import ExcelJS from "exceljs";
const B = "http://127.0.0.1:3000";
const D = "demo.ecoleconnect.test";
const out = process.env.SHOTS_DIR ?? "./captures";
let ok = 0, ko = 0;
const t = (n, c, i = "") => { if (c) { ok++; console.log("  ✓", n); } else { ko++; console.log("  ✗", n, i); } };
const browser = await chromium.launch({ args: ["--no-sandbox"] });
const errors = [];

async function ctx(mobile = false) {
  const c = await browser.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: 1366, height: 900 } });
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("response", (r) => { if (r.status() >= 500) errors.push(`${r.status()} ${r.url()}`); });
  return p;
}
async function login(p, id, pwd = "Demo2026!") {
  await p.goto(B + espace(id));
  await p.fill("#f-identifier", ident(id));
  await p.fill("#f-password", pwd);
  await p.click("button[type=submit]");
  await p.waitForLoadState("networkidle");
}
const shot = (p, n, full = true) => p.screenshot({ path: `${out}/${n}.png`, fullPage: full });

console.log("Connexion");
let p = await ctx();
await p.goto(B + "/"); await shot(p, "01-demarrage", false);
await p.goto(B + "/admin"); t("page protégée → connexion", p.url() === B + "/");
await shot(p, "02-connexion", false);
await p.click("button[type=submit]"); await p.waitForTimeout(500);
t("formulaire vide → messages d'erreur", (await p.textContent("body")).includes("Saisissez votre mot de passe"));
await login(p, `proviseur@${D}`, "mauvais");
t("mauvais mot de passe → message clair", (await p.textContent("body")).includes("Identifiant ou mot de passe incorrect"));
await p.goto(B + "/mot-de-passe-oublie"); await p.fill("#f-email", `proviseur@${D}`); await p.click("button[type=submit]"); await p.waitForTimeout(1500);
t("mot de passe oublié → confirmation", (await p.textContent("body")).includes("Si un compte correspond"));
await shot(p, "03-mot-de-passe-oublie", false);

console.log("Administration");
await login(p, `proviseur@${D}`);
t("proviseur → /admin", p.url().endsWith("/admin"));
await shot(p, "04-admin-tableau-de-bord");
await p.goto(B + "/admin/eleves"); await shot(p, "05-admin-eleves");
await p.fill("input[name=q]", "Diop"); await p.click("form[role=search] button"); await p.waitForLoadState("networkidle");
t("recherche « Diop »", (await p.locator("tbody tr").count()) >= 2);
// création élève avec erreurs puis correcte
await p.goto(B + "/admin/eleves/nouveau");
await p.click("button[type=submit]"); await p.waitForTimeout(800);
t("création sans champs → erreurs par champ", (await p.textContent("body")).includes("Le matricule est obligatoire"));
await p.fill("#f-matricule", "E2E-0001"); await p.fill("#f-first_name", "Ndeye"); await p.fill("#f-last_name", "Test");
await p.selectOption("#f-gender", "F"); await p.fill("#f-birth_date", "2010-05-04");
await p.selectOption("#f-class_id", { label: "2nde S" });
await p.click("button[type=submit]"); await p.waitForURL(/\/admin\/eleves\/[0-9a-f-]+/);
t("élève créé → fiche", (await p.textContent("body")).includes("Élève créé avec succès") && (await p.textContent("body")).includes("2nde S"));
const studentUrl = p.url();
// modification
await p.fill("#f-birth_place", "Thiès"); await p.locator("form").filter({ hasText: "Informations" }).first();
await p.click("text=Enregistrer les modifications"); await p.waitForTimeout(1000);
t("modification enregistrée", (await p.textContent("body")).includes("Fiche élève enregistrée"));
// changement de classe
await p.selectOption("select[name=class_id]", { label: "2nde L" }); await p.click("text=Changer de classe"); await p.waitForTimeout(1000);
await p.reload(); t("changement de classe", (await p.textContent("body")).includes("2nde L"));
// création compte
await p.click("text=Créer le compte"); await p.waitForTimeout(2000);
const pwd = await p.locator("code").first().textContent().catch(() => null);
t("compte élève créé + mot de passe provisoire", !!pwd && pwd.startsWith("Ec-"), pwd);
await shot(p, "06-admin-fiche-eleve");
// archivage
await p.click("text=Archiver l'élève"); await p.click("text=Confirmer l'archivage"); await p.waitForTimeout(1000);
await p.reload(); t("archivage", (await p.textContent("body")).includes("Archivé"));
await p.click("text=Réactiver"); await p.locator("button:has-text('Confirmer')").first().click(); await p.waitForTimeout(1000);

// import Excel
const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("x");
ws.addRow(["Matricule","Prénom","Nom","Sexe","Naissance","Lieu","Adresse","Tél","Classe"]);
ws.addRow(["IMP-001","Coumba","Import","F","12/02/2009","Dakar","","","1ère S1"]);
ws.addRow(["IMP-002","Babacar","Import","M","31/02/2009","","","",""]);
ws.addRow(["IMP-003","Saliou","Import","M","","","","","Classe Inconnue"]);
ws.addRow(["DEMO-LYC-0001","Doublon","X","M","","","","",""]);
await wb.xlsx.writeFile("/tmp/import.xlsx");
await p.goto(B + "/admin/eleves"); await p.click("text=Importer une liste");
await p.setInputFiles("input[type=file]", "/tmp/import.xlsx"); await p.click("button:has-text('Importer')"); await p.waitForTimeout(2500);
const body = await p.textContent("body");
t("import : 1 importé, 1 doublon ignoré, 2 erreurs", body.includes("1 élève(s) importé(s), 1 déjà présent(s), 2 ligne(s) en erreur"), body.match(/\d+ élève\(s\) importé.*?erreur\./)?.[0]);
await shot(p, "07-admin-import-excel");
const [dl] = await Promise.all([p.waitForEvent("download"), p.click("text=Exporter (Excel)")]);
t("export Excel téléchargé", (await dl.suggestedFilename()).endsWith(".xlsx"));

await p.goto(B + "/admin/enseignants"); await shot(p, "08-admin-enseignants");
await p.goto(B + "/admin/classes"); await shot(p, "09-admin-classes");
await p.click("text=Tle S2"); await p.waitForLoadState("networkidle"); await shot(p, "10-admin-classe-detail");
const coef = p.locator("input[name=coefficient]").first(); await coef.fill("abc");
await p.locator("button:has-text('Enregistrer')").first().click(); await p.waitForTimeout(800);
t("coefficient invalide refusé", (await p.textContent("body")).includes("Coefficient entre"));
await p.goto(B + "/admin/matieres"); await shot(p, "11-admin-matieres");
await p.goto(B + "/admin/parametres"); await shot(p, "12-admin-parametres");
await p.goto(B + "/admin/journal"); await shot(p, "13-admin-journal");
t("journal contient les actions", (await p.textContent("body")).includes("Ndeye Test"));
await p.goto(B + "/admin/bientot/finances"); await shot(p, "14-module-a-venir", false);
await p.goto(B + "/super-admin"); t("admin ne peut pas ouvrir le Super Admin", !p.url().includes("/super-admin"));

console.log("Nouveau compte élève (créé par l'admin)");
let pe = await ctx();
await login(pe, "e2e.0001", pwd);
t("connexion par identifiant + mot de passe provisoire", pe.url().endsWith("/eleve"));
await pe.close();

console.log("Enseignant");
p = await ctx();
await login(p, "prof.maths");
t("connexion par identifiant → /enseignant", p.url().endsWith("/enseignant"));
await shot(p, "15-enseignant-tableau-de-bord");
await p.locator("a[href^='/enseignant/classes/']").first().click(); await p.waitForLoadState("networkidle");
await shot(p, "16-enseignant-classe");
await p.goto(B + "/admin/eleves"); t("enseignant bloqué hors de son espace", !p.url().includes("/admin"));

console.log("Parent");
p = await ctx(true);
await login(p, "parent.diop");
t("parent → /parent", p.url().endsWith("/parent"));
t("parent voit ses 2 enfants", (await p.locator("h2:has-text('DIOP')").count()) === 2);
await shot(p, "17-parent-mobile");
await p.click("summary"); await shot(p, "18-parent-mobile-menu", false);

console.log("Élève");
p = await ctx(true);
await login(p, "awa.diop"); t("élève → /eleve", p.url().endsWith("/eleve"));
await shot(p, "19-eleve-mobile");

console.log("Super Administrateur");
p = await ctx();
await login(p, "superadmin");
t("super admin → /super-admin", p.url().endsWith("/super-admin"));
await shot(p, "20-super-admin");
await p.goto(B + "/super-admin/etablissements");
await p.fill("#f-name", "Établissement E2E (test)"); await p.fill("#f-code", "E2E-TEST");
await p.fill("#f-admin_name", "Admin E2E"); await p.fill("#f-admin_email", `admin.e2e@${D}`);
await p.click("text=Créer l'établissement"); await p.waitForTimeout(2500);
t("création d'un établissement + admin", (await p.textContent("body")).includes("créé (essai"));
await shot(p, "21-super-admin-etablissements");
await p.goto(B + "/super-admin/abonnements"); await shot(p, "22-super-admin-abonnements");
await p.goto(B + "/super-admin/acces-support"); await shot(p, "23-super-admin-acces-support");

console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`);
console.log("Erreurs navigateur/serveur :", errors.length ? errors : "aucune");
await browser.close();
process.exit(ko || errors.length ? 1 : 0);
