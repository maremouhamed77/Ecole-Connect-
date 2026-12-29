// « Vie de l'école » dans le navigateur : liste déroulante propre à chaque école, inscriptions, idées, photos.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/vie-ecole.mjs
// (base locale, données de démonstration fraîches : le script modifie les rubriques des deux écoles fictives)
import { ident, unfoldMenu } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-vie-ecole", API = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(API ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [], tag = Date.now().toString(36);
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
const H = { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "return=representation" };
const api = (path, body, method = "POST") => fetch(API + path, { method, headers: H, body: body && JSON.stringify(body) }).then((r) => r.json());

// Une direction hors démonstration pour la 2e école : les comptes de démonstration n'envoient pas de fichiers
const [inst] = await api("/rest/v1/schools?code=eq.DEMO-INST&select=id", null, "GET");
const dir = await api("/auth/v1/admin/users", { email: `dir.${tag}@vie.example`, password: "Demo2026!", email_confirm: true, user_metadata: { full_name: "Directeur Essai" } });
const [mb] = await api("/rest/v1/memberships", { school_id: inst.id, user_id: dir.id, role: "admin", staff_title: "Directeur" });

// État de départ : les rubriques du modèle, sans inscription
for (const q of ["life_sections?slug=like.journal-*", "life_signups?created_by=not.is.null", `life_activities?title=like.Match*`, `school_events?title=like.Match*`]) await fetch(API + "/rest/v1/" + q, { method: "DELETE", headers: H });
await api("/rest/v1/life_sections?visible=is.false", { visible: true }, "PATCH");
await api(`/rest/v1/schools?id=eq.${inst.id}`, { school_type: "superieur" }, "PATCH"); // l'école Y est un établissement supérieur
await api("/rest/v1/life_activities?title=eq." + encodeURIComponent("Club de théâtre"), { capacity: 25 }, "PATCH");
await api(`/rest/v1/life_sections?slug=eq.metiers&school_id=eq.${inst.id}`, { title: "Des études à l'entreprise" }, "PATCH");

async function login(id, mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  await p.goto(B); await p.fill("#f-identifier", id); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); return p;
}
const [adminX, adminY, eleve, parent, prof] = await Promise.all([
  login(await ident("proviseur")), login(mb.login_no), login(await ident("eleve.awa"), true), login(await ident("parent.diop"), true), login(await ident("prof.maths"))]);
const shot = async (p, n, fullPage = false) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png`, fullPage }); };
const menu = (p) => p.locator("aside").getByRole("button", { name: /Vie de l'école/ });
const list = async (p) => (await p.locator("aside li a").allTextContents()).map((x) => x.trim());
const hide = async (p, titles) => { for (const x of titles) { await p.locator("li.card", { has: p.getByText(x, { exact: true }) }).getByRole("button", { name: "Masquer" }).click(); await p.locator("li.card", { has: p.getByText(x, { exact: true }) }).getByText("Masquée").waitFor(); } };

await t("école X : masque des rubriques et ajoute la sienne", async () => {
  await adminX.goto(B + "/admin/vie-ecole/rubriques");
  await hide(adminX, ["Ambassadeurs de l'environnement", "Découverte des métiers", "Concours et prix", "Tableau d'affichage"]);
  await adminX.fill("#f-title", "Journal du lycée"); await adminX.fill("#f-intro", "Articles et photos par les élèves."); await adminX.selectOption("#f-icon", "lecture");
  await adminX.getByRole("button", { name: "Ajouter", exact: true }).click(); await adminX.getByText("Rubrique ajoutée.").waitFor();
  await shot(adminX, "1-ecole-x-rubriques");
});
await t("école Y : 3 rubriques, autres noms", async () => {
  await adminY.goto(B + "/admin/vie-ecole/rubriques");
  await hide(adminY, ["Événements", "Délégués de classe", "Ambassadeurs de l'environnement", "Tableau d'affichage", "Prix de l'entrepreneuriat", "Clubs et activités"]);
  await adminY.locator("li.card", { hasText: "Des études à l'entreprise" }).getByRole("link", { name: "Modifier" }).click();
  await adminY.getByRole("heading", { name: "Modifier la rubrique" }).waitFor();
  await adminY.fill("#f-title", "Stages en entreprise"); await adminY.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await adminY.locator("li.card", { hasText: "Stages en entreprise" }).waitFor();
});
await t("la liste déroulante diffère d'une école à l'autre", async () => {
  await adminX.goto(B + "/admin"); await adminY.goto(B + "/admin");
  await unfoldMenu(adminX); await unfoldMenu(adminY); await menu(adminX).click(); await menu(adminY).click();
  const [x, y] = [await list(adminX), await list(adminY)];
  must(x.length === 7 && x.includes("Journal du lycée"), "X : " + x); must(y.length === 4 && y.includes("Stages en entreprise") && !y.includes("Journal du lycée"), "Y : " + y);
  for (const p of [adminX, adminY]) must(await p.locator("aside li a").last().evaluate((a) => { const r = a.getBoundingClientRect(), m = a.closest("[data-menu]").getBoundingClientRect(); return r.bottom <= m.bottom + 1; }), "la liste ouverte dépasse du menu");
  await shot(adminX, "2-menu-ecole-x"); await shot(adminY, "2-menu-ecole-y");
});
await t("un choix de la liste ouvre sa page", async () => {
  await adminY.locator("aside").getByRole("link", { name: "Stages en entreprise" }).click();
  await adminY.getByRole("heading", { name: "Stages en entreprise", level: 1 }).waitFor();
});
await t("école Y publie une fiche avec photo et PDF, puis les supprime", async () => {
  await adminY.getByText("Publier dans cette rubrique").click();
  await adminY.fill("#f-title", "Stage en banque " + tag); await adminY.fill("#f-description", "Deux mois d'observation.");
  await adminY.getByRole("button", { name: "Publier", exact: true }).click(); await adminY.getByRole("heading", { name: "Stage en banque " + tag }).waitFor();
  const image = await adminY.screenshot();
  await adminY.locator("input[type=file]").setInputFiles([{ name: "photo.png", mimeType: "image/png", buffer: image }, { name: "programme.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") }]);
  await adminY.getByRole("link", { name: "programme.pdf" }).waitFor();
  await adminY.waitForFunction(() => [...document.querySelectorAll("main li.card img")].some((i) => { i.loading = "eager"; return i.naturalWidth > 0; }));
  const url = await adminY.locator("main li.card img").first().getAttribute("src");
  const r = await adminX.context().request.get(B + url); must(r.status() === 404, "l'école X ouvre la photo : " + r.status());
  const card = adminY.locator("li.card", { hasText: tag }).last(); await card.getByRole("button", { name: "Supprimer", exact: true }).last().click(); await card.getByRole("button", { name: "Confirmer" }).click();
  await adminY.getByRole("heading", { name: "Stage en banque " + tag }).waitFor({ state: "detached" });
  const left = await api("/rest/v1/life_files?select=id&school_id=eq." + inst.id, null, "GET"); must(left.length === 0, "fichiers restants");
  const objects = await api("/storage/v1/object/list/vie-ecole", { prefix: inst.id }); must(objects.length === 0, "objets restants " + JSON.stringify(objects));
});
await t("élève : ouvre la liste sur téléphone, s'inscrit à un club puis se retire", async () => {
  await eleve.locator("header summary").click(); await eleve.locator("header").getByRole("button", { name: /Vie de l'école/ }).click();
  await shot(eleve, "3-eleve-menu-telephone");
  await eleve.locator("header").locator("a[href='/eleve/vie-ecole']").click(); await eleve.getByRole("heading", { name: "Vie de l'école", level: 1 }).waitFor();
  await shot(eleve, "4-eleve-accueil-telephone", true);
  await eleve.locator("main ul").getByRole("link", { name: /Clubs et activités/ }).click();
  const card = eleve.locator("li.card", { hasText: "Club de théâtre" });
  await card.getByRole("button", { name: "Je participe" }).click(); await card.getByText("Vous participez").waitFor(); await card.getByText("1 inscrit sur 25 places").waitFor();
  await shot(eleve, "5-eleve-clubs-telephone", true);
  await card.getByRole("button", { name: "Annuler l'inscription" }).click(); await card.getByRole("button", { name: "Confirmer" }).click(); await card.getByRole("button", { name: "Je participe" }).waitFor();
  await card.getByRole("button", { name: "Je participe" }).click(); await card.getByText("Vous participez").waitFor();
});
await t("sortie : l'élève est renvoyé vers son parent, qui l'inscrit", async () => {
  await eleve.goto(B + "/eleve/vie-ecole/sorties"); await eleve.getByText("Un parent/tuteur vous inscrit depuis son espace.").waitFor();
  await parent.goto(B + "/parent/vie-ecole/sorties"); await parent.getByRole("button", { name: /^Inscrire / }).first().click(); await parent.getByText(/est inscrit\(e\)/).waitFor();
  await shot(parent, "6-parent-sortie-telephone", true);
});
await t("déléguée : propose une idée, la direction l'accepte, elle entre dans les événements", async () => {
  await eleve.goto(B + "/eleve/vie-ecole/delegues"); await eleve.getByText("Déléguée", { exact: false }).first().waitFor({ state: "attached" }).catch(() => {});
  await eleve.fill("#f-title", "Match des délégués " + tag); await eleve.fill("#f-description", "Un match amical entre classes.");
  await eleve.getByRole("button", { name: "Envoyer", exact: true }).click(); await eleve.getByText("Un événement a besoin d'une date.").waitFor();
  await eleve.fill("#f-date", new Date(Date.now() + 15 * 864e5).toISOString().slice(0, 10));
  await eleve.getByRole("button", { name: "Envoyer", exact: true }).click(); await eleve.getByText("Idée envoyée à l'établissement").waitFor();
  await shot(eleve, "7-deleguee-telephone", true);
  await adminX.goto(B + "/admin/vie-ecole"); await adminX.getByRole("link", { name: /idées de délégués|idée d'un délégué/ }).click();
  const card = adminX.locator("li.card", { hasText: tag }); await card.waitFor(); await shot(adminX, "8-direction-idees");
  await card.getByRole("button", { name: "Accepter et publier" }).click(); await card.getByText("Acceptée").waitFor();
  await prof.goto(B + "/enseignant/vie-ecole/evenements"); await prof.getByRole("heading", { name: "Match des délégués " + tag }).waitFor();
});
await t("direction : voit les inscrits, modifie une fiche", async () => {
  await adminX.goto(B + "/admin/vie-ecole/clubs");
  const card = adminX.locator("li.card", { hasText: "Club de théâtre" }); await card.getByText(/Voir les inscrits/).click(); await card.getByText(/DIOP Awa/).waitFor();
  await shot(adminX, "9-direction-clubs", true);
  await card.getByRole("link", { name: "Modifier" }).click(); await adminX.waitForFunction(() => document.querySelector("#f-title")?.value === "Club de théâtre");
  await adminX.fill("#f-capacity", "30"); await adminX.getByRole("button", { name: "Enregistrer", exact: true }).click(); await adminX.getByText("sur 30 places").waitFor();
});
await t("une rubrique masquée ou d'une autre école n'ouvre rien", async () => {
  for (const x of ["concours", "metiers"]) { const r = await eleve.goto(B + "/eleve/vie-ecole/" + x); must(r.status() === 404 || await eleve.getByText(/404|introuvable|could not be found/i).count(), x + " " + r.status()); }
  const r = await fetch(B + "/eleve/vie-ecole", { redirect: "manual" }); must(r.status === 307, "sans connexion : " + r.status);
});
await t("aucun débordement horizontal sur téléphone", async () => {
  for (const [p, h] of [[eleve, "/eleve"], [parent, "/parent"]]) for (const x of ["", "/evenements", "/delegues", "/clubs", "/parrainage"]) {
    await p.goto(B + h + "/vie-ecole" + x); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); must(w <= 0, `${h}${x} : ${w} px`);
  }
});
await t("aucune erreur dans la console", async () => must(!errs.length, [...new Set(errs)].join(" || ").slice(0, 600)));
await b.close();
await api("/auth/v1/admin/users/" + dir.id, null, "DELETE").catch(() => {});
console.log(`\n${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
