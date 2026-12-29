// Impayés : liste, relance par message, ce que reçoit le parent, paiement, WhatsApp, dans le navigateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/impayes.mjs
// (base locale, données de démonstration fraîches : reset_demo_school())
import { ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-impayes";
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
const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: `${out}/${n}.png` }); };
const svc = async (path, method, body) => { const r = await fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + path, { method, headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY, Authorization: "Bearer " + process.env.SUPABASE_SERVICE_ROLE_KEY, "Content-Type": "application/json", Prefer: "return=representation" }, body: body && JSON.stringify(body) }); const x = await r.text(); if (!r.ok) throw new Error(path + " " + x); return x ? JSON.parse(x) : null; };
// Une échéance passée de plus : au moins un enfant de la famille Diop est en retard, quelle que soit la date du jour
const [sch] = await svc("/rest/v1/schools?select=id,academic_years(id,is_current)&code=eq.DEMO-LYC", "GET");
await svc("/rest/v1/fee_items", "POST", { school_id: sch.id, academic_year_id: sch.academic_years.find((y) => y.is_current).id, label: "Sortie pédagogique", amount_xof: 500000, due_on: new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10) });

const [admin, tel, parent, eleve, prof] = await Promise.all([login("proviseur"), login("proviseur", true), login("parent.diop", true), login("eleve.awa"), login("prof.maths")]);
const list = (p) => p.locator("main ul.space-y-4 > li"), diop = (p) => list(p).filter({ hasText: "DIOP" }).filter({ has: p.getByRole("button", { name: "Relancer par message" }) }).first();
let page;

await t("accueil, menu et Finances mènent à la page", async () => {
  await admin.goto(B + "/admin"); await admin.locator("main").getByRole("link", { name: /en retard de paiement/ }).waitFor(); must(await admin.locator('aside a[href="/admin/impayes"]').count(), "menu");
  await admin.goto(B + "/admin/finances"); await admin.getByRole("link", { name: "Relancer les impayés" }).click(); await admin.waitForURL(/\/admin\/impayes$/);
});
await t("chaque élève avec son montant et le détail", async () => {
  must(await list(admin).count() > 5, "vide"); must(await list(admin).first().getByText(/échéance du/).count(), "détail"); await shot(admin, "1-impayes");
  await tel.goto(B + "/admin/impayes"); await shot(tel, "2-impayes-telephone");
});
await t("jamais relancés", async () => {
  await admin.locator("main").getByRole("link", { name: /Jamais relancés/ }).click(); await admin.waitForURL(/relance=jamais/); await admin.waitForFunction(() => !/Dernière relance le/.test(document.querySelector("main").innerText));
});
await t("relancer un parent par message, une seule fois par jour", async () => {
  await admin.goto(B + "/admin/impayes?q=diop"); const li = diop(admin); page = await li.locator("h2 a").getAttribute("href");
  await li.getByRole("button", { name: "Relancer par message" }).click(); await li.getByText("Relance envoyée pour 1 élève").waitFor(); await li.getByText(/Dernière relance le .* par message/).waitFor(); await shot(admin, "3-relance-envoyee");
  await li.getByRole("button", { name: "Relancer par message" }).click(); await li.getByText("Déjà relancé aujourd'hui").waitFor();
});
await t("le parent reçoit le montant et le détail", async () => {
  await parent.goto(B + "/parent/messages"); await parent.locator("main").getByText("Frais de scolarité à régler").first().click(); await parent.getByText("Sortie pédagogique, échéance du").waitFor(); await shot(parent, "4-parent-message");
});
await t("relance groupée : ceux déjà relancés ne reçoivent rien", async () => {
  await admin.goto(B + "/admin/impayes"); const f = admin.getByRole("button", { name: "Envoyer les relances" });
  if (await f.count()) { await f.click(); await admin.getByText(/depuis moins de 7 jours\.$/).waitFor(); }
});
await t("fiche des frais : historique, puis payé en entier, l'élève quitte la liste", async () => {
  await admin.goto(B + page); const s = admin.locator("#relance"); await s.getByText(/Relance par message le/).waitFor(); await shot(admin, "5-fiche-frais");
  await admin.fill("#f-amount", "2 000 000"); await admin.getByRole("button", { name: "Enregistrer le paiement" }).click(); await s.getByText("Tout est à jour.").waitFor();
  await admin.goto(B + "/admin/impayes?q=diop"); must(!await admin.locator(`main a[href="${page}"]`).count(), "encore là");
});
await t("WhatsApp : bloqué dans la démonstration, refusé depuis un autre site", async () => {
  const post = (origin) => admin.context().request.post(B + "/admin/impayes/whatsapp", { form: { eleve: "00000000-0000-0000-0000-000000000000" }, headers: { origin }, maxRedirects: 0 });
  must(/démonstration/.test(await (await post(B)).text()), "pas bloqué"); must((await post("https://exemple.org")).status() === 403, "accepté");
});
await t("WhatsApp dans une vraie école : le bon numéro et le montant", async () => {
  const email = `whatsapp.${Date.now()}@exemple.test`, u = await svc("/auth/v1/admin/users", "POST", { email, password: "Demo2026!", email_confirm: true });
  try {
    await svc("/rest/v1/memberships", "POST", { school_id: sch.id, user_id: u.id, role: "admin" }); await svc(`/rest/v1/profiles?id=eq.${u.id}`, "PATCH", { legacy_login: true });
    const p = await login(email); await p.goto(B + "/admin/impayes"); 
    // La démonstration tire ses paiements au hasard : on rattache un parent au premier élève de la liste, pour en avoir toujours un.
    const sid = (await p.locator('main li.card h2 a').first().getAttribute("href")).split("/").pop(), [par0] = await svc(`/rest/v1/parents?select=id&phone=not.is.null&school_id=eq.${sch.id}`, "GET");
    if (!(await svc(`/rest/v1/student_parents?select=parent_id&student_id=eq.${sid}`, "GET")).length) await svc("/rest/v1/student_parents", "POST", { student_id: sid, parent_id: par0.id, relationship: "père" });
    await p.reload(); const form = p.locator('form[action="/admin/impayes/whatsapp"]').first();
    const eleve = await form.locator("[name=eleve]").inputValue(), par = await form.locator("[name=parent]").inputValue(), [{ phone }] = await svc(`/rest/v1/parents?select=phone&id=eq.${par}`, "GET");
    const r = await p.context().request.post(B + "/admin/impayes/whatsapp", { form: { eleve, parent: par }, headers: { origin: B }, maxRedirects: 0 });
    const to = decodeURIComponent(r.headers().location ?? ""); must(r.status() === 303 && to.startsWith("https://wa.me/221" + phone.replace(/\D/g, "").slice(-9) + "?text=Bonjour") && /FCFA à payer/.test(to), r.status() + " " + to);
  } finally { await svc(`/auth/v1/admin/users/${u.id}`, "DELETE"); }
});
await t("parent, élève et enseignant : pas d'accès", async () => {
  for (const p of [parent, eleve, prof]) { await p.goto(B + "/admin/impayes"); must(!p.url().includes("/admin"), p.url()); }
});
await t("rien ne déborde sur téléphone", async () => {
  for (const u of ["/admin/impayes", page, "/admin/finances"]) { await tel.goto(B + u); must(await tel.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), u); }
});
if (errs.length) { ko++; console.log("  ✗ erreurs de page :", [...new Set(errs)].slice(0, 5)); }
console.log(`\nRésultat : ${ok} réussis, ${ko} échec(s)`);
await b.close(); process.exit(ko ? 1 : 0);
