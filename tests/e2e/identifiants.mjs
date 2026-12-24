// Identifiants automatiques : ajout manuel, ajout depuis une classe, import Excel, fiche de l'élève et du parent.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/identifiants.mjs   (base locale, après seed-demo)
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const ExcelJS = createRequire(new URL("../../web/package.json", import.meta.url))("exceljs");
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-identifiants";
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [], run = Date.now().toString(36).replace(/\d/g, (d) => "abcdefghij"[d]);
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function login(mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(B); await p.fill("#f-identifier", await ident("proviseur")); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); return p;
}
const [admin, tel] = await Promise.all([login(), login(true)]);
const shot = async (p, n, fullPage = false) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png`, fullPage }); };
const FICHE = /eleves\/[0-9a-f-]{36}/, save = (p) => p.locator("main form button[type=submit]").last().click();
// Élève mineur : son identifiant n'apparaît pas (voir mineurs.mjs), son numéro et l'identifiant du parent/tuteur oui
const ids = async (p) => { const x = await p.locator("main").innerText(); must(!/ELV-\d/.test(x), "identifiant d'un mineur affiché"); return [x.match(/N° (\S+) ·/)?.[1], x.match(/PAR-\d{4}-(\S+)/)?.[1]]; };
let first, classe, fiche;

await t("depuis une classe : ajouter un élève, classe déjà choisie, numéro facultatif", async () => {
  await admin.goto(B + "/admin/classes"); await admin.locator('main a[href^="/admin/classes/"]').first().click(); await admin.waitForURL(/classes\/[0-9a-f-]{36}/);
  classe = admin.url().split("/").pop(); await admin.getByRole("link", { name: "+ Ajouter", exact: true }).click(); await admin.waitForSelector("#f-class_id");
  must(await admin.inputValue("#f-class_id") === classe, "classe non choisie"); await admin.fill("#f-first_name", "Fatou"); await admin.fill("#f-last_name", "Essai" + run); await shot(admin, "1-ajout");
});
await t("la fiche montre le numéro et l'identifiant du parent/tuteur dès l'ajout", async () => {
  await save(admin); await admin.waitForURL(FICHE); fiche = admin.url().split("?")[0]; const [e, p] = await ids(admin); must(e && e === p, `${e} / ${p}`); first = Number(e); must(first > 0, e); await shot(admin, "2-fiche");
});
await t("élève suivant de la même classe : numéro suivant", async () => {
  await admin.getByRole("link", { name: "En ajouter un autre dans la même classe" }).click(); await admin.waitForURL(/nouveau/); must(await admin.inputValue("#f-class_id") === classe, "classe");
  await admin.fill("#f-first_name", "Moussa"); await admin.fill("#f-last_name", "Essai" + run); await save(admin); await admin.waitForURL(FICHE); must(Number((await ids(admin))[0]) === first + 1, "suite");
});
await t("la liste de la classe affiche les numéros", async () => {
  await admin.goto(B + "/admin/classes/" + classe); must(new RegExp(`\\b0*${first}\\b`).test(await admin.locator("main").innerText()), "absent"); await shot(admin, "3-classe", true);
});
await t("numéro déjà pris, écrit autrement : refusé sur le champ", async () => {
  const n = `T-${run}`; for (const [m, wait] of [[n, FICHE], [n.replace("-", " "), null]]) {
    await admin.goto(B + "/admin/eleves/nouveau"); await admin.fill("#f-matricule", m); await admin.fill("#f-first_name", "Awa"); await admin.fill("#f-last_name", "Numero" + run); await save(admin);
    if (wait) await admin.waitForURL(wait); else await admin.getByText("est déjà celui d'un autre élève").waitFor();
  }
});
await t("parent/tuteur rattaché : son identifiant s'affiche avant la création du compte", async () => {
  await admin.goto(fiche); const f = admin.locator("form").filter({ hasText: "Ajouter un nouveau parent/tuteur" }); await f.locator("[name=first_name]").fill("Aminata"); await f.locator("[name=phone]").fill("+221 77 000 00 09"); await f.locator("[name=relationship]").selectOption("mère");
  await f.getByRole("button", { name: "Ajouter le parent/tuteur" }).click(); await f.getByText("Parent/Tuteur ajouté").waitFor(); await admin.reload();
  await admin.getByRole("link", { name: /^Aminata ESSAI/ }).click(); await admin.waitForURL(/parents\/[0-9a-f-]{36}/); must(new RegExp(`PAR-\\d{4}-0*${first}\\b`).test(await admin.locator("main").innerText()), "absent");
});
const upload = async (rows) => {
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Élèves"); ws.addRow(["Matricule", "Prénom", "Nom", "Sexe", "Naissance", "Lieu", "Adresse", "Téléphone", "Classe"]);
  for (const [m, ...r] of rows) { const row = ws.addRow([m, ...r]); if (typeof m === "number") row.getCell(1).numFmt = "00000"; }
  await admin.goto(B + "/admin/eleves"); await admin.locator("summary", { hasText: "Importer une liste" }).click();
  await admin.setInputFiles("input[type=file]", { name: "liste.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(await wb.xlsx.writeBuffer()) });
  await admin.getByRole("button", { name: "Importer", exact: true }).click(); await admin.getByText(/élève\(s\) importé\(s\)/).waitFor();
  return admin.locator("details table tbody tr").allInnerTexts();
};
const nom = "Excel" + run, own = 90000 + Math.floor(Math.random() * 9000), list = [
  ["", "Awa", nom, "F", "01/02/2010"], ["", "Awa", nom, "F", "05/06/2011"], [own, "Binta", nom, "F", ""], ["", "Cheikh", nom, "M", ""], [`X-${run}`, "Demba", nom, "M", ""], [`x${run}`, "Eva", nom, "F", ""], ["", "Cheikh", nom, "M", ""]];
await t("import Excel : numéros attribués dans l'ordre, numéros de l'école gardés, doublons signalés", async () => {
  const r = await upload(list), no = r.map((x) => x.match(/n° ([^)]+)\)/)?.[1]);
  must(r.length === 7, r.length + " lignes"); must(no[2] === String(own), "zéros ou numéro perdus : " + r[2]);
  must(Number(no[0]) === own + 1 && Number(no[1]) === own + 2 && Number(no[3]) === own + 3, "ordre : " + no.join());
  must(/déjà pris par Demba/.test(r[5]) && /déjà enregistré/.test(r[6]), r.slice(5).join(" | ")); await shot(admin, "4-import");
});
await t("même fichier importé deux fois : aucun doublon", async () => { const r = await upload(list); must(r.every((x) => x.includes("ignoré")), r.join(" | ")); });
await t("modèle Excel : la colonne du numéro garde les zéros", async () => {
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await (await admin.request.get(B + "/admin/eleves/modele")).body()); must(wb.worksheets[0].getColumn(1).numFmt === "@", "format");
});
await t("fiche sur téléphone : rien ne dépasse", async () => {
  await tel.goto(fiche); await ids(tel); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement"); await shot(tel, "5-fiche-telephone");
});
await t("aucune erreur dans le navigateur", async () => must(!errs.length, errs.join(" | ")));
await b.close(); console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
