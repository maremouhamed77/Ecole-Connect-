// Élève mineur : identifiant remis à la demande d'un parent/tuteur, lien de parenté, fiche des accès d'une classe.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/mineurs.mjs   (base locale ; crée sa propre école)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-mineurs", PWD = "EssaiLocal2026!";
const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!/127\.0\.0\.1|localhost/.test(API ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const run = Date.now().toString(36);
const api = async (path, body, method = "POST") => {
  const r = await fetch(API + path, { method, headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json", prefer: "return=representation" }, body: body && JSON.stringify(body) });
  const x = await r.text(); if (!r.ok) throw new Error(path + " : " + x); return x ? JSON.parse(x) : null;
};
const row = async (table, body) => (await api("/rest/v1/" + table, body))[0];
const school = await row("schools", { name: "Collège Essai", code: `MIN-${run}`.toUpperCase(), school_type: "college" }), sid = { school_id: school.id };
const boss = await api("/auth/v1/admin/users", { email: `chef.${run}@essai.ecoleconnect.invalid`, password: PWD, email_confirm: true, user_metadata: { full_name: "Fatou Sall", civility: "Mme" } });
const { login_no } = await row("memberships", { ...sid, user_id: boss.id, role: "admin" });
const year = await row("academic_years", { ...sid, label: "2026-2027", starts_on: "2026-10-01", ends_on: "2027-07-31", is_current: true });
const level = await row("levels", { ...sid, name: "6e", sort_order: 1 }), cls = await row("classes", { ...sid, name: "6e A", level_id: level.id, academic_year_id: year.id });
const kid = async (first_name, last_name, birth_date) => {
  const s = await row("students", { ...sid, first_name, last_name, birth_date }); await row("enrollments", { ...sid, student_id: s.id, class_id: cls.id, academic_year_id: year.id }); return s;
};
const awa = await kid("Awa", "Ndiaye", "2015-03-12"), moussa = await kid("Moussa", "Fall", null), grand = await kid("Ibrahima", "Sarr", "2005-01-01");
const uncle = await row("parents", { ...sid, first_name: "Ousmane", last_name: "Fall", civility: "M", phone: "+221 77 000 00 01" });
await row("student_parents", { student_id: moussa.id, parent_id: uncle.id, relationship: "parent" }); // ancien rattachement, sans lien précisé

const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function login(mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => errs.push(e.message));
  await p.goto(B); await p.fill("#f-identifier", login_no); await p.fill("#f-password", PWD); await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); return p;
}
const [p, tel] = await Promise.all([login(), login(true)]);
const shot = async (x, n, fullPage = true) => { await x.waitForTimeout(700); await x.screenshot({ path: `${out}/${n}.png`, fullPage }); };
const text = () => p.locator("main").innerText(), sheet = (s) => `${B}/admin/eleves/${s.id}`;
const add = p.locator("form").filter({ hasText: "Ajouter un nouveau parent/tuteur" }), demand = p.locator('section[aria-label="Demande du parent/tuteur"]');

await t("mineure sans tuteur : aucun identifiant ni bouton de création, on explique quoi faire", async () => {
  await p.goto(sheet(awa)); const x = await text(); must(!/ELV-/.test(x) && x.includes("Remis à la demande d'un parent/tuteur"), "identifiant affiché");
  must(!(await p.getByRole("button", { name: "Créer le compte" }).count()), "création proposée"); await demand.getByText("Rattachez d'abord un parent/tuteur").waitFor();
});
await t("lien de parenté obligatoire", async () => {
  await add.locator("[name=first_name]").fill("Khady"); await add.locator("[name=phone]").fill("+221 77 000 00 02");
  must(!(await add.locator("[name=relationship_other]").isVisible()), "champ libre visible trop tôt");
  await add.getByRole("button", { name: "Ajouter le parent/tuteur" }).click(); await add.getByText("Précisez le lien de parenté.").waitFor();
});
await t("« autre » : le lien se précise à la main", async () => {
  await add.locator("[name=relationship]").selectOption("autre"); must(await add.locator("[name=relationship_other]").isVisible(), "champ libre absent");
  await add.getByRole("button", { name: "Ajouter le parent/tuteur" }).click(); await add.getByText("Précisez le lien, en lettres").waitFor();
  await add.locator("[name=relationship_other]").fill("Cousine"); await add.getByRole("button", { name: "Ajouter le parent/tuteur" }).click();
  await p.locator("#tuteurs li", { hasText: "Khady NDIAYE" }).getByText("cousine ·").waitFor();
});
await t("le lien se corrige sur la fiche", async () => {
  const li = p.locator("#tuteurs li", { hasText: "Khady NDIAYE" }); await li.getByText("Modifier le lien de parenté").click();
  must(await li.locator("[name=relationship]").inputValue() === "autre" && await li.locator("[name=relationship_other]").inputValue() === "cousine", "valeur actuelle perdue");
  await li.locator("[name=relationship]").selectOption("tante"); await li.getByRole("button", { name: "Enregistrer le lien" }).click(); await li.getByText("tante ·").waitFor();
  await p.goto(sheet(awa)); await shot(p, "1-fiche-sans-demande");
});
await t("demande enregistrée : identifiant affiché, compte possible, demande annulable", async () => {
  await demand.locator("[name=channel]").selectOption("par téléphone"); await demand.getByRole("button", { name: "Enregistrer la demande" }).click();
  await demand.getByText("Khady NDIAYE (tante)").waitFor(); must(/ELV-\d{4}-0001/.test(await text()), "identifiant absent"); await shot(p, "2-demande-enregistree");
  await demand.getByRole("button", { name: "Annuler la demande" }).click(); await demand.getByRole("button", { name: "Confirmer l'annulation" }).click();
  await demand.getByRole("button", { name: "Enregistrer la demande" }).waitFor(); must(!/ELV-/.test(await text()), "identifiant encore là");
  await demand.getByRole("button", { name: "Enregistrer la demande" }).click(); await p.getByRole("button", { name: "Créer le compte" }).first().click(); await p.getByText("Mot de passe provisoire (à").waitFor();
});
await t("ancien rattachement sans lien : signalé à préciser", async () => {
  await p.goto(sheet(moussa)); must((await text()).includes("lien à préciser") && (await text()).includes("Sans date de naissance"), "non signalé");
  await p.goto(B + "/admin/parents"); must(/Moussa \(N° \d+, lien à préciser\)/.test(await text()) && /Awa \(N° \d+, tante\)/.test(await text()), "liste");
  await shot(p, "3-liste");
});
await t("accès d'une classe : le mineur sans demande est écarté et signalé, le majeur et les tuteurs reçoivent leur accès", async () => {
  await p.goto(B + "/admin/acces"); await p.selectOption("#f-class_id", cls.id); await p.getByRole("button", { name: "Générer les accès" }).click(); await p.getByText("1 élève(s) mineur(s) sans demande").waitFor();
  const x = await p.locator("main table").innerText(); must(/Ibrahima SARR\s+Élève\s+ELV/.test(x) && /Ousmane FALL\s+Parent\/Tuteur\s+PAR/.test(x) && !/Moussa/.test(x), x);
  must(await p.getByRole("link", { name: "FALL Moussa" }).count() === 1, "lien vers la fiche"); await shot(p, "4-acces-classe");
});
await t("menu et journal", async () => {
  await p.goto(B + "/admin/journal"); must((await text()).includes("Demande d'identifiant élève"), "journal");
  must(await p.locator('aside a[href="/admin/parents"]', { hasText: "Parents/Tuteurs" }).count() === 1, "menu");
});
await t("téléphone : rien ne dépasse", async () => {
  for (const [u, n] of [[sheet(moussa), "5-telephone"], [B + "/admin/parents", null], [B + "/admin/acces", null]]) {
    await tel.goto(u); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement " + u); if (n) await shot(tel, n);
  }
});
await t("aucune erreur dans le navigateur", async () => must(!errs.length, errs.join(" | ")));
await b.close(); await api(`/rest/v1/schools?id=eq.${school.id}`, null, "DELETE"); await api(`/auth/v1/admin/users/${boss.id}`, null, "DELETE");
console.log(`\n${ok} réussis, ${ko} échec(s)`); process.exit(ko ? 1 : 0);
