// Dossiers incomplets : pièces demandées, pointage, relance, et ce que voit le parent, dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/dossiers.mjs
// (base locale, données de démonstration fraîches : reset_demo_school())
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-dossiers";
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
const [admin, tel, parent, eleve, prof] = await Promise.all([login("proviseur"), login("proviseur", true), login("parent.diop", true), login("eleve.awa"), login("prof.maths")]);
const AWA = "DEMO-LYC-0049"; // deux élèves s'appellent Awa Diop
const card = (p, name) => p.locator("main ul.space-y-4 > li").filter({ hasText: name }).first();

await t("accueil et menu : nombre de dossiers incomplets", async () => {
  await admin.goto(B + "/admin"); await admin.locator('main a[href="/admin/dossiers"]').first().waitFor();
  must(await admin.locator('aside a[href="/admin/dossiers"]').count(), "menu"); await shot(admin, "1-accueil");
});
await t("chaque dossier dit ce qui manque", async () => {
  await admin.goto(B + "/admin/dossiers"); must(await admin.locator("main ul.space-y-4 > li").count() > 5, "vide");
  await shot(admin, "2-dossiers-incomplets"); await tel.goto(B + "/admin/dossiers"); await shot(tel, "3-dossiers-telephone");
});
await t("filtre par pièce", async () => {
  await admin.selectOption("#piece", { label: "Photos d'identité" }); await admin.getByRole("button", { name: "Afficher" }).click(); await admin.waitForURL(/piece=/);
  const li = admin.locator("main ul.space-y-4 > li"), n = await li.count(); must(n > 0 && n === await li.filter({ hasText: "Photos d'identité" }).count(), "filtre");
});
await t("relancer un parent par message, une seule fois par jour", async () => {
  await admin.goto(B + "/admin/dossiers?q=diop"); const li = card(admin, AWA);
  await li.getByRole("button", { name: "Relancer par message" }).click(); await li.getByText("Relance envoyée pour 1 dossier").waitFor(); await li.getByText(/Dernière relance le .* par message/).waitFor();
  await shot(admin, "4-relance-envoyee");
  await li.getByRole("button", { name: "Relancer par message" }).click(); await li.getByText("Déjà relancé aujourd'hui").waitFor();
});
await t("le parent est prévenu : accueil, message, liste", async () => {
  await parent.goto(B + "/parent"); await parent.getByText(/document\(s\) à fournir/).waitFor(); await shot(parent, "5-parent-accueil");
  await parent.goto(B + "/parent/messages"); await parent.locator("main").getByText("Documents à fournir").first().click(); await parent.getByText("- Extrait de naissance").waitFor(); await shot(parent, "6-parent-message");
  await parent.goto(B + "/parent/documents"); await parent.getByText("Bien reçus").waitFor(); await shot(parent, "7-parent-documents");
});
await t("relance groupée : ceux déjà relancés ne reçoivent rien", async () => {
  await admin.goto(B + "/admin/dossiers"); await admin.fill("#f-deadline", new Date(Date.now() + 12 * 864e5).toISOString().slice(0, 10));
  await admin.getByRole("button", { name: "Envoyer les relances" }).click(); await admin.getByText(/déjà relancés? depuis moins de 7 jours/).waitFor();
});
await t("un clic sur Reçu : la pièce ne manque plus, le parent le voit", async () => {
  await admin.goto(B + "/admin/dossiers?q=diop"); const li = card(admin, AWA);
  await li.getByRole("button", { name: /Extrait de naissance/ }).click(); await admin.waitForFunction(() => ![...document.querySelectorAll("main ul.space-y-4 > li")].some((x) => x.innerText.includes("DEMO-LYC-0049")));
  await admin.goto(B + "/admin/dossiers?etat=complets&q=diop"); must(await card(admin, AWA).getByText("Complet", { exact: true }).count(), "pas complet");
  await parent.goto(B + "/parent/documents"); const kid = parent.getByRole("link", { name: /^Awa/ }); if (await kid.count()) await kid.click(); await parent.getByText("Le dossier est complet").waitFor();
});
await t("pointer une classe : seules les cases changées partent", async () => {
  await admin.goto(B + "/admin/dossiers/pointage"); const box = admin.locator("main table input[type=checkbox]:not(:checked)"); const n = await box.count(); must(n > 0, "aucune case");
  const first = await box.first().getAttribute("aria-label"); await admin.getByLabel(first, { exact: true }).check(); must(await admin.locator("input[name=change]").count() === 1, "changements"); await shot(admin, "8-pointer-une-classe");
  await admin.getByRole("button", { name: "Enregistrer le pointage" }).click(); await admin.getByText("Enregistré (1 pièce)").waitFor();
  await admin.reload(); must(await admin.getByLabel(first, { exact: true }).isChecked() && await box.count() === n - 1, "pas gardé");
});
await t("pièces demandées : ajouter, modifier, retirer, redemander", async () => {
  await admin.goto(B + "/admin/dossiers/pieces"); await shot(admin, "9-pieces-demandees");
  await admin.getByLabel("Carnet de vaccination").check(); await admin.getByRole("button", { name: "Ajouter les pièces cochées" }).click();
  const li = admin.locator("main li").filter({ hasText: "Carnet de vaccination" }).first(); await li.getByText("Modifier").click();
  await li.locator("[name=detail]").fill("Page des vaccins"); await li.getByRole("button", { name: "Enregistrer" }).click(); await li.getByText("Page des vaccins").first().waitFor();
  await li.getByRole("button", { name: "Ne plus demander" }).click(); await li.getByRole("button", { name: "Oui, retirer" }).click(); await admin.getByRole("button", { name: "Redemander" }).click();
  await admin.getByRole("button", { name: "Redemander" }).waitFor({ state: "detached" });
});
await t("fiche élève : dispenser d'une pièce", async () => {
  await admin.goto(B + "/admin/dossiers?q=diop"); await card(admin, "DIOP").locator("h2 a").click(); await admin.waitForURL(/eleves\//);
  const s = admin.locator("#pieces"); await s.getByRole("button", { name: /Carnet de vaccination : Dispenser/ }).click(); await s.getByText("Dispensé", { exact: true }).waitFor(); await s.scrollIntoViewIfNeeded(); await shot(admin, "10-fiche-eleve");
});
await t("WhatsApp : bloqué dans la démonstration (numéros fictifs), refusé depuis un autre site", async () => {
  const post = (origin) => admin.context().request.post(B + "/admin/dossiers/whatsapp", { form: { eleve: "00000000-0000-0000-0000-000000000000" }, headers: { origin }, maxRedirects: 0 });
  must(/démonstration/.test(await (await post(B)).text()), "pas bloqué"); must((await post("https://exemple.org")).status() === 403, "accepté");
});
await t("WhatsApp dans une vraie école : le bon numéro et le message déjà écrit", async () => {
  // Compte d'administration provisoire, hors comptes de démonstration
  const svc = async (path, method, body) => { const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + path, { method, headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "return=representation" }, body: body && JSON.stringify(body) }); const x = await r.text(); must(r.ok, x); return x ? JSON.parse(x) : null; };
  const email = `whatsapp.${Date.now()}@exemple.test`, u = await svc("/auth/v1/admin/users", "POST", { email, password: "Demo2026!", email_confirm: true });
  try {
    const [st] = await svc("/rest/v1/students?select=id,school_id,schools!inner(code),student_parents!inner(parents!inner(id,phone))&last_name=eq.Diop&schools.code=eq.DEMO-LYC&student_parents.parents.phone=not.is.null&limit=1", "GET");
    await svc("/rest/v1/memberships", "POST", { school_id: st.school_id, user_id: u.id, role: "admin" }); await svc(`/rest/v1/profiles?id=eq.${u.id}`, "PATCH", { legacy_login: true });
    const p = await login(email), par = st.student_parents[0].parents;
    const r = await p.context().request.post(B + "/admin/dossiers/whatsapp", { form: { eleve: st.id, parent: par.id }, headers: { origin: B }, maxRedirects: 0 });
    const to = decodeURIComponent(r.headers().location ?? ""); must(r.status() === 303 && to.startsWith("https://wa.me/221" + par.phone.replace(/\D/g, "").slice(-9) + "?text=Bonjour") && /- /.test(to), r.status() + " " + to + (await r.text()));
  } finally { await svc(`/auth/v1/admin/users/${u.id}`, "DELETE"); }
});
await t("élève de lycée et enseignant : rien", async () => {
  await eleve.goto(B + "/eleve"); must(!await eleve.locator('a[href="/eleve/documents"]').count(), "menu élève"); await eleve.goto(B + "/eleve/documents"); must(eleve.url().endsWith("/eleve"), eleve.url());
  for (const p of ["", "/pointage", "/pieces"]) { await prof.goto(B + "/admin/dossiers" + p); must(!prof.url().includes("/admin"), p); }
});
await t("rien ne déborde sur téléphone", async () => {
  for (const [p, u] of [[tel, "/admin"], [tel, "/admin/dossiers"], [tel, "/admin/dossiers/pointage"], [tel, "/admin/dossiers/pieces"], [parent, "/parent"], [parent, "/parent/documents"]]) { await p.goto(B + u); must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), u); }
});
if (errs.length) { ko++; console.log("  ✗ erreurs de page :", [...new Set(errs)].slice(0, 5)); }
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
await b.close(); process.exit(ko ? 1 : 0);
