// Accès distincts de l'équipe (direction, administration, surveillant, comptable) dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/roles.mjs (données de démonstration, base locale)
import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-roles";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 3).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function page(mobile) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true } : { viewport: { width: 1360, height: 900 } });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  return p;
}
async function login(id, mobile = false) {
  const p = await page(mobile);
  await p.goto(B + espace(id)); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(espace)?$/.test(u.pathname)); return p;
}
const shot = (p, n) => p.screenshot({ path: `${out}/${n}.png`, fullPage: true });
const PAGES = ["eleves", "eleves/nouveau", "enseignants", "parents", "classes", "matieres", "emplois-du-temps", "notes", "bulletins", "absences", "messages", "messages/nouveau", "communication", "finances", "finances/frais",
  "cours-en-ligne", "travail-a-distance", "configuration", "acces", "utilisateurs", "parametres", "journal", "abonnement", "assistance",
  "suivi", "impayes", "dossiers", "documents", "heures", "evaluations", "vie-ecole"];
const open = { surveillant: ["eleves", "emplois-du-temps", "absences"], comptable: ["eleves", "finances", "finances/frais", "impayes", "abonnement"], administration: PAGES.filter((x) => x !== "utilisateurs"), direction: PAGES };
const [surv, compta, dir, sec] = await Promise.all([login("surveillant"), login("comptable"), login("proviseur"), login("secretariat")]);
const who = { surveillant: surv, comptable: compta, direction: dir, administration: sec };

await Promise.all(Object.entries(who).map(([role, p]) => t(`${role} : seules ses pages s'ouvrent, menu identique aux droits`, async () => {
  await p.goto(B + "/admin");
  const nav = await p.$$eval("aside nav a", (a) => a.map((x) => x.getAttribute("href").replace("/admin", "").slice(1)).filter((x) => x && !x.startsWith("vie-ecole/")));
  const wanted = open[role].filter((x) => !x.includes("/"));
  must(nav.sort().join() === [...wanted].sort().join(), `menu : ${nav}`);
  for (const x of PAGES) {
    const r = await p.context().request.get(`${B}/admin/${x}`, { maxRedirects: 0 });
    const html = r.status() === 200 ? await r.text() : "";
    const refused = r.status() === 307 || /NEXT_REDIRECT;[^"]*\/admin;/.test(html);
    must(refused !== open[role].includes(x) && r.status() < 400, `${x} : ${r.status()} refusé=${refused}`);
  }
  for (const [x, allowed] of [["eleves/export", OFFICE(role)], ["eleves/modele", OFFICE(role)], ["finances/export", role !== "surveillant"]]) {
    const r = await p.context().request.get(`${B}/admin/${x}`, { maxRedirects: 0 });
    must((r.status() === 200) === allowed, `${x} : ${r.status()}`);
  }
})));
function OFFICE(r) { return r === "direction" || r === "administration"; }

await t("surveillant : accueil, puis enregistre et supprime une absence", async () => {
  await surv.goto(B + "/admin"); await surv.waitForSelector("text=Bonjour Monsieur Fall"); await surv.waitForSelector("text=Motifs envoyés par les familles"); await shot(surv, "surveillant-accueil");
  await surv.goto(B + "/admin/absences"); await surv.click("summary:has-text('Enregistrer une absence')");
  await surv.selectOption("#f-student_id", { index: 5 }); await surv.fill("#f-reason", "Test surveillant"); await surv.click("button:has-text('Enregistrer')"); await surv.waitForSelector("text=Enregistré.");
  await surv.goto(B + "/admin/absences?filtre=toutes");
  const li = surv.locator("li.card", { hasText: "Test surveillant" }).first(); await li.locator("button:has-text('Supprimer')").click(); await li.locator("button:has-text('erreur de saisie')").click();
  await surv.waitForFunction(() => !document.body.innerText.includes("Motif retenu : Test surveillant"));
});
const awaNo = (await ident("eleve.awa")).replace(/^ELV-\d{4}-/, "");
const openAwa = async (p) => { await p.goto(B + "/admin/eleves?q=" + awaNo); await p.locator("tbody tr").first().locator("a").click(); await p.waitForURL(/eleves\/[0-9a-f-]{36}/); await p.waitForSelector("h2:has-text('Parents/Tuteurs')"); };
await t("surveillant : fiche élève en consultation, notes médicales et téléphone", async () => {
  await openAwa(surv); await surv.waitForSelector("text=Asthme"); await surv.waitForSelector("a[href^='tel:']");
  must(await surv.locator("main .card form").count() === 0, "formulaire présent"); await shot(surv, "surveillant-eleve");
});
await t("surveillant : emploi du temps en consultation", async () => {
  await surv.goto(B + "/admin/emplois-du-temps"); must(!(await surv.locator("text=Ajouter un cours").count()) && !(await surv.locator("button:has-text('Retirer')").count()), "modification possible"); await shot(surv, "surveillant-edt");
});
await t("comptable : accueil, fiche élève sans note médicale, puis paiement", async () => {
  await compta.goto(B + "/admin"); await compta.waitForSelector("text=Derniers paiements reçus"); await shot(compta, "comptable-accueil");
  await openAwa(compta); must(!(await compta.content()).includes("Asthme"), "note médicale visible"); await shot(compta, "comptable-eleve");
  await compta.click("a:has-text('Frais et paiements')"); await compta.fill("#f-amount", "1 500"); await compta.click("button:has-text('Enregistrer le paiement'), button:has-text('Enregistrer')"); await compta.waitForSelector("main [role=status]");
});
await t("direction : modifie une note médicale, la retrouve, puis la remet", async () => {
  await openAwa(dir); const f = dir.locator("#f-medical_notes"); const old = await f.inputValue(); must(old.includes("Asthme"), old);
  for (const v of [old + " (test)", old]) { await f.fill(v); await dir.click("button:has-text('Enregistrer les modifications')"); await dir.waitForSelector("text=Fiche élève enregistrée"); await dir.reload(); must(await f.inputValue() === v, "non enregistrée"); }
  await dir.waitForSelector("text=Informations médicales"); await dir.waitForSelector("button:has-text('Supprimer définitivement')");
});
await t("administration : pas de suppression définitive", async () => { await openAwa(sec); must(!(await sec.locator("text=Supprimer définitivement").count()), "bouton visible"); });
await t("direction : page Équipe avec les accès", async () => {
  await dir.goto(B + "/admin/utilisateurs"); must(await dir.locator("tbody tr").count() === 4, "4 membres attendus"); must(await dir.locator("tbody select").count() === 3, "son propre accès est modifiable"); await shot(dir, "direction-equipe");
});
await t("mobile : accueils et barre d'onglets", async () => {
  for (const r of ["surveillant", "comptable"]) { const p = await login(r, true); await p.waitForSelector("nav[aria-label='Navigation rapide'] a >> nth=3"); must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement"); await shot(p, `mobile-${r}`); }
});
await t("aucune erreur JavaScript", async () => must(!errs.length, errs.slice(0, 3).join(" | ")));
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`); await b.close(); process.exit(ko ? 1 : 0);
