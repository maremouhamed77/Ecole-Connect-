// Évaluation des professeurs dans le navigateur : étoiles de l'élève, puis administration et Super Admin.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/evaluations.mjs
// (base locale, données de démonstration fraîches : reset_demo_school())
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-evaluations";
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function login(id, mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  await p.goto(B); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); return p;
}
const shot = async (p, n, fullPage = false) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png`, fullPage }); };
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const [admin, eleve, prof, boss] = await Promise.all([login("proviseur"), login("eleve.awa", true), login("prof.maths"), login("superadmin")]);
const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

await t("élève : le raccourci est en première place", async () => {
  await eleve.goto(B + "/eleve"); const first = eleve.getByRole("navigation", { name: "Raccourcis" }).getByRole("link").first();
  must(/Évaluer mes professeurs/.test(await first.innerText()), await first.innerText()); await shot(eleve, "1-eleve-accueil");
});
const card = () => eleve.locator("main li.card").first();
let n0;
await t("élève : sans étoile ni justification, rien ne part", async () => {
  await eleve.goto(B + "/eleve/evaluations"); n0 = await eleve.locator("main li.card").count(); must(n0 > 1, "aucun professeur");
  await card().getByRole("button", { name: "Envoyer" }).click(); await card().getByText("Touchez une étoile pour donner votre note").first().waitFor();
});
await t("élève : un clic sur la 4e étoile, justification demandée, étoiles gardées", async () => {
  await card().locator("label").nth(3).click(); await card().getByText("4 sur 5 · Bien").waitFor();
  await card().getByRole("button", { name: "Envoyer" }).click(); await card().getByText("Justifiez votre note").first().waitFor();
  must(await card().getByRole("radio").nth(3).isChecked(), "étoiles perdues"); must(await wide(eleve), "déborde");
  await card().getByRole("textbox").fill("Les explications sont claires, merci pour les exercices."); await shot(eleve, "2-eleve-etoiles");
});
await t("élève : envoyé une seule fois, le professeur passe dans « Déjà évalués »", async () => {
  await card().getByRole("button", { name: "Envoyer" }).click(); await eleve.getByText("Déjà évalués").waitFor();
  must(await eleve.locator("main li.card").count() === n0 - 1, "toujours affiché"); await shot(eleve, "3-eleve-envoye", true);
});
await t("administration : participation sans aucun nom, prolongation", async () => {
  await admin.goto(B + "/admin/evaluations"); await admin.getByText(/^1 élève sur \d+ a répondu/).waitFor(); must(!(await admin.locator("main").innerText()).includes("Awa"), "nom visible");
  await shot(admin, "4-admin");
  await admin.getByText("Prolonger ou renommer").click(); await admin.locator("details[open] input[name=closes_on]").fill(day(20));
  await admin.getByRole("button", { name: "Enregistrer" }).click(); await admin.getByText("au " + day(20).split("-").reverse().join("/")).waitFor();
});
await t("administration : résultats d'une évaluation terminée", async () => {
  await admin.getByRole("link", { name: "Début d'année" }).click(); await admin.waitForURL(/evaluations\/.+/); await admin.getByText("Lire les justifications").first().click(); await shot(admin, "5-resultats");
});
await t("le professeur n'a ni menu ni accès", async () => {
  must(!(await prof.locator('a[href*="evaluations"]').count()), "lien"); await prof.goto(B + "/admin/evaluations"); must(!prof.url().includes("/admin"), prof.url());
});
await t("administration : clôturer ferme la page de l'élève", async () => {
  await admin.goto(B + "/admin/evaluations"); await admin.getByRole("button", { name: "Clôturer maintenant" }).click(); await admin.getByRole("button", { name: "Oui, clôturer" }).click();
  await admin.getByText("Aucune évaluation n'est active").waitFor(); await eleve.goto(B + "/eleve/evaluations"); await eleve.getByText("Aucune évaluation n'est ouverte").waitFor();
  must(!(await eleve.locator('a[href="/eleve/evaluations"]').count()), "menu");
});
await t("Super Admin : active une évaluation depuis la fiche de l'école", async () => {
  await boss.goto(B + "/super-admin/etablissements"); const href = await boss.locator("main tr, main li").filter({ hasText: "DEMO-LYC" }).locator('a[href*="/etablissements/"]').first().getAttribute("href"); await boss.goto(B + href);
  const f = boss.locator("section.card").filter({ hasText: "Activer une évaluation" }); await f.locator("input[name=title]").fill("Fin de trimestre"); await f.locator("input[name=closes_on]").fill(day(5));
  await f.getByRole("button", { name: "Activer l'évaluation" }).click(); await boss.getByRole("button", { name: "Clôturer maintenant" }).waitFor();
  await boss.getByText("Fin de trimestre").first().scrollIntoViewIfNeeded(); await shot(boss, "6-super-admin");
  await eleve.goto(B + "/eleve/evaluations"); await eleve.getByRole("button", { name: "Envoyer" }).first().waitFor();
});
console.log(errs.length ? "Erreurs navigateur : " + [...new Set(errs)].join("\n") : "Aucune erreur navigateur");
console.log(`${ok} réussis, ${ko} échec(s)`); await b.close(); process.exit(ko || errs.length ? 1 : 0);
