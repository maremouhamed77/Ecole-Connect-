// Élèves à suivre, documents en un clic, heures des vacataires, dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/administration.mjs
// (base locale, données de démonstration fraîches : reset_demo_school())
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-administration";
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
const [admin, tel, prof] = await Promise.all([login("proviseur"), login("proviseur", true), login("prof.maths")]);
const confirm = async (scope, label, yes) => { await scope.getByRole("button", { name: label, exact: true }).first().click(); await scope.getByRole("button", { name: yes, exact: true }).first().click(); };

await t("l'accueil mène aux trois fonctions", async () => {
  await admin.locator('main a[href="/admin/suivi"]').first().waitFor();
  for (const h of ["/admin/suivi", "/admin/documents", "/admin/heures"]) must(await admin.locator(`main a[href="${h}"]`).count(), h);
  await shot(admin, "1-accueil");
});
await t("élèves à suivre : chaque élève a une raison chiffrée", async () => {
  await admin.goto(B + "/admin/suivi");
  const n = await admin.locator("main ul.space-y-4 > li").count(); must(n > 0, "vide");
  must(await admin.getByText(/Moyenne passée de/).count(), "baisse absente");
  await shot(admin, "2-eleves-a-suivre"); await tel.goto(B + "/admin/suivi"); await shot(tel, "3-eleves-a-suivre-telephone");
});
await t("actions conseillées : sur l'accueil et sur chaque élève", async () => {
  must(await admin.locator("main ol li").getByText(/^1\. /).count() > 0, "aucun conseil");
  await tel.goto(B + "/admin"); await tel.getByRole("heading", { name: "Actions conseillées" }).scrollIntoViewIfNeeded(); await shot(tel, "3b-accueil-conseils-telephone");
  must(await tel.locator('section[aria-labelledby="actions-conseillees"] li').count() > 0, "accueil vide");
});
await t("un message conseillé s'ouvre déjà rédigé, sans être envoyé", async () => {
  await admin.goto(B + "/admin/suivi?etat=en_suivi"); await admin.getByRole("link", { name: "Préparer le message à la famille" }).first().click(); await admin.waitForURL(/modele=/);
  must(await admin.getByRole("link", { name: "Créer les accès" }).count() || await admin.locator("#f-body").count(), "ni message ni explication");
  // Élève dont un parent a un compte
  const K = process.env.SUPABASE_SERVICE_ROLE_KEY, [kid] = await (await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/rest/v1/student_parents?select=students!inner(id,first_name),parents!inner(user_id,schools!inner(code))&parents.user_id=not.is.null&parents.schools.code=eq.DEMO-LYC&limit=1", { headers: { apikey: K, authorization: "Bearer " + K } })).json();
  await admin.goto(`${B}/admin/messages/nouveau?eleve=${kid.students.id}&modele=rencontre`); const name = kid.students.first_name;
  const body = await admin.locator("#f-body").inputValue(); must(body.startsWith("Bonjour,") && body.includes(name) && body.includes("Cordialement"), "message : " + body); must((await admin.locator("#f-subject").inputValue()).includes(name), "objet vide"); await shot(admin, "3c-message-prepare");
});
await t("« C'est fait » : le conseil est noté et n'est plus proposé", async () => {
  await admin.goto(B + "/admin/suivi"); const li = admin.locator("main ul.space-y-4 > li").first(), name = await li.locator("h2 a").innerText();
  const title = (await li.locator("ol li strong").first().innerText()).replace(/^1\. /, "");
  await li.getByRole("button", { name: "C'est fait" }).first().click(); await admin.waitForTimeout(1500);
  await admin.goto(B + "/admin/suivi?etat=en_suivi"); const f = admin.locator("main ul.space-y-4 > li").filter({ hasText: name });
  must(await f.locator("ul li", { hasText: title }).count(), "pas dans le suivi"); must(!(await f.locator("ol li strong", { hasText: title }).count()), "encore conseillé");
  await shot(admin, "3d-conseil-fait");
});
await t("noter un appel : l'élève passe en suivi", async () => {
  const li = admin.locator("main ul.space-y-4 > li").first(), name = await li.locator("h2 a").innerText();
  await li.getByText("Noter une action").click(); await li.locator("textarea").fill("Famille jointe, rendez-vous lundi.");
  await li.getByRole("button", { name: "Enregistrer" }).click(); await admin.waitForTimeout(1500);
  await admin.goto(B + "/admin/suivi?etat=en_suivi");
  must(await admin.getByRole("link", { name }).count() && await admin.getByText("rendez-vous lundi").count(), "pas en suivi");
});
await t("seuils modifiés : la liste change", async () => {
  await admin.goto(B + "/admin/suivi"); await admin.getByText("À partir de quand un élève est signalé").click();
  await admin.fill("#f-low_average", "15"); await admin.getByRole("button", { name: "Enregistrer les seuils" }).click(); await admin.getByText("Seuils enregistrés").waitFor();
  await admin.goto(B + "/admin/suivi"); const many = await admin.locator("main ul.space-y-4 > li").count(); must(many > 6, "toujours " + many);
  await admin.getByText("À partir de quand un élève est signalé").click();
  await admin.fill("#f-low_average", "8"); await admin.getByRole("button", { name: "Enregistrer les seuils" }).click(); await admin.getByText("Seuils enregistrés").waitFor();
});
const pdf = async (page, click, file) => {
  const [resp] = await Promise.all([page.context().waitForEvent("response", (r) => /\/documents\/[0-9a-f-]{36}/.test(r.url())), click()]);
  must(resp.status() === 200 && resp.headers()["content-type"] === "application/pdf", "pas un PDF : " + resp.status());
  const r = await page.context().request.get(resp.url()); writeFileSync(`${out}/${file}.pdf`, await r.body()); return resp.url();
};
let url;
await t("documents : certificat, attestation et cartes de la classe", async () => {
  await admin.goto(B + "/admin/documents"); await shot(admin, "4-documents");
  const row = admin.locator("main ul.divide-y").first().locator("li").first();
  url = await pdf(admin, () => row.getByRole("button", { name: "Certificat" }).click(), "certificat");
  await pdf(admin, () => row.getByRole("button", { name: "Attestation" }).click(), "attestation");
  await pdf(admin, () => admin.getByRole("button", { name: "Cartes d'élève" }).click(), "cartes");
  await admin.goto(B + "/admin/documents"); must(await admin.locator("#registre li").count() >= 14, "registre");
  const no = await admin.locator("#registre li a").last().innerText();
  await admin.fill("[name=numero]", no.toLowerCase()); await admin.getByRole("button", { name: "Vérifier" }).click(); await admin.waitForURL(/numero/);
  must(await admin.locator("#registre li").count() === 1, "recherche");
});
await t("un enseignant n'ouvre ni les documents ni les heures", async () => {
  must((await prof.context().request.get(url)).status() === 404, "document lisible");
  must((await prof.context().request.post(B + "/documents", { form: { type: "carte", eleves: "00000000-0000-0000-0000-000000000000" }, headers: { origin: B } })).status() === 403, "édition possible");
  for (const p of ["suivi", "documents", "heures"]) { await prof.goto(B + "/admin/" + p); must(!prof.url().includes("/admin"), p); }
});
await t("un formulaire d'un autre site est refusé", async () => must((await admin.context().request.post(B + "/documents", { form: { type: "carte" }, headers: { origin: "https://exemple.org" } })).status() === 403, "accepté"));
await t("heures : vérifier, valider le mois d'avant, PDF et Excel", async () => {
  await admin.goto(B + "/admin/heures"); await shot(admin, "5-heures"); await tel.goto(B + "/admin/heures"); await shot(tel, "6-heures-telephone");
  await admin.getByRole("link", { name: "← Mois précédent" }).click(); await admin.waitForURL(/mois=/);
  await admin.locator("main table a").first().click(); await admin.waitForURL(/heures\/[0-9a-f-]{36}/);
  if (await admin.getByRole("button", { name: "Tous ont eu lieu" }).count()) await confirm(admin, "Tous ont eu lieu", "Oui, les compter tous");
  await admin.getByRole("button", { name: "Valider l'état du mois" }).waitFor();
  await admin.getByText("Ajouter une heure hors emploi du temps").click();
  const m = new URL(admin.url()).searchParams.get("mois");
  await admin.selectOption("#f-class_id", { index: 1 }); await admin.fill("#f-day", m + "-02"); await admin.fill("#f-starts", "19:00"); await admin.fill("#f-ends", "20:30"); await admin.fill("#f-note", "Rattrapage");
  await admin.getByRole("button", { name: "Ajouter", exact: true }).click(); await admin.getByText("Hors emploi du temps · ").first().waitFor();
  await confirm(admin, "Valider l'état du mois", "Oui, valider"); await admin.getByText("Les chiffres ne bougent plus").waitFor();
  must(await admin.getByRole("button", { name: "Rouvrir pour corriger" }).count(), "réouverture déjà armée après la validation"); await shot(admin, "7-etat-valide");
  const r = await admin.context().request.get(B + (await admin.getByRole("link", { name: "État du mois (PDF)" }).getAttribute("href"))); must(r.headers()["content-type"] === "application/pdf", "pdf"); writeFileSync(out + "/etat.pdf", await r.body());
  const x = await admin.context().request.get(`${B}/admin/heures/export?mois=${m}`); must(x.status() === 200 && /spreadsheet/.test(x.headers()["content-type"]), "excel");
});
await t("jours sans cours", async () => {
  await admin.goto(B + "/admin/heures"); await admin.fill("#f-label", "Congés de fin d'année"); await admin.fill("#f-starts_on", "2026-12-24"); await admin.fill("#f-ends_on", "2027-01-03");
  await admin.getByRole("button", { name: "Ajouter", exact: true }).click(); await admin.getByText(/du 24\/12\/2026 au/).waitFor();
});
await t("fiche enseignant : contrat et taux enregistrés", async () => {
  await admin.goto(B + "/admin/enseignants"); await admin.getByRole("link", { name: /NDIAYE/ }).click(); await admin.waitForURL(/enseignants\/[0-9a-f-]{36}/);
  await admin.selectOption("#f-contract_kind", "vacataire"); await admin.fill("#f-hourly_rate", "7000"); await admin.getByRole("button", { name: "Enregistrer" }).click(); await admin.getByText("Enseignant enregistré").waitFor();
  await admin.goto(B + "/admin/heures"); must(await admin.getByRole("link", { name: /NDIAYE/ }).count(), "absent des vacataires");
});
await t("l'appel de l'enseignant, tous présents, arrive dans ses heures", async () => {
  await prof.goto(B + "/enseignant/appel"); await prof.getByRole("button", { name: "Valider l'appel" }).click(); await prof.getByText(/Appel enregistré : tous/).waitFor(); await prof.reload();
  must(await prof.getByText("Appel fait", { exact: true }).count(), "pas noté");
  await admin.getByRole("link", { name: /NDIAYE/ }).click(); await admin.waitForURL(/heures\/[0-9a-f-]{36}/); must(await admin.getByText(/Appel fait/).count(), "absent côté administration");
});
await t("fiche élève : documents et suivi", async () => {
  await admin.goto(B + "/admin/suivi?etat=en_suivi"); await admin.locator("main h2 a").first().click(); await admin.waitForURL(/eleves\/[0-9a-f-]{36}/);
  must(await admin.getByRole("button", { name: "Certificat" }).count() && await admin.getByRole("heading", { name: "Suivi" }).count(), "manque"); await shot(admin, "8-fiche-eleve", true);
});
await t("rien ne déborde sur téléphone", async () => {
  for (const p of ["/admin", "/admin/suivi", "/admin/documents", "/admin/heures"]) { await tel.goto(B + p); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), p); }
  await tel.goto(B + "/admin/documents"); await shot(tel, "9-documents-telephone");
});
if (errs.length) { ko++; console.log("  ✗ erreurs de page :", [...new Set(errs)].slice(0, 5)); }
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
await b.close(); process.exit(ko ? 1 : 0);
