// École d'essai (bêta) : création par le Super Admin, remplissage fictif, avis d'un testeur, cloisonnement.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/beta.mjs (base locale uniquement)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-beta", D = "@essai.ecoleconnect.invalid", PWD = "EssaiLocal2026!";
const API = process.env.NEXT_PUBLIC_SUPABASE_URL, KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(API ?? "")) throw new Error("Base locale uniquement");
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
const open = async (mobile) => { const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true } : { viewport: { width: 1360, height: 900 } }) }); const p = await c.newPage(); p.setDefaultTimeout(12000); p.on("pageerror", (e) => errs.push(e.message)); return p; };
const login = async (p, id, pwd) => { await p.goto(B + "/"); await p.fill("#f-identifier", id); await p.fill("#f-password", pwd); await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); };
const H = { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" };
const rest = async (path, init = {}) => { const r = await fetch(API + path, { headers: H, ...init }); const x = await r.text(); return { status: r.status, data: x ? JSON.parse(x) : null }; };
const run = Date.now().toString(36).toUpperCase(), mail = `super-${run.toLowerCase()}${D}`;
const u = (await rest("/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ email: mail, password: PWD, email_confirm: true, user_metadata: { full_name: "Super Essai" } }) })).data;
await rest(`/rest/v1/profiles?id=eq.${u.id}`, { method: "PATCH", body: JSON.stringify({ is_super_admin: true }) });
const supId = (await rest(`/rest/v1/profiles?id=eq.${u.id}&select=login_no`)).data[0].login_no;
const sup = await open(); await login(sup, supId, PWD);
const made = {};
for (const type of ["lycee", "college", "superieur"]) await t(`${type} : école d'essai créée et remplie`, async () => {
  const code = `B${type.slice(0, 3).toUpperCase()}-${run}`;
  await sup.goto(B + "/super-admin/beta"); const f = sup.locator("form", { has: sup.locator("[name=admin_email]") });
  await f.locator("[name=name]").fill("Essai " + type); await f.locator("[name=code]").fill(code); await f.locator("[name=school_type]").selectOption(type);
  await f.locator("[name=admin_name]").fill("Chef Fictif"); await f.locator("[name=admin_email]").fill(`chef-${code.toLowerCase()}${D}`); await f.getByRole("button", { name: "Créer l'école d'essai" }).click();
  await sup.getByText(/60 élèves fictifs ajoutés/).waitFor();
  const said = await f.innerText();
  const s = (await rest(`/rest/v1/schools?code=eq.${code}&select=id,beta,is_demo`)).data[0]; must(s.beta && s.is_demo, "école non marquée");
  made[type] = { school: s.id, id: said.match(/ADM-[A-Z]{3}-\d\d-\d{3,4}/)[0], pwd: (await f.locator("code").first().innerText()).trim() };
  const n = async (x, q = "") => (await rest(`/rest/v1/${x}?school_id=eq.${s.id}${q}&select=*`)).data;
  must((await n("teachers")).length === 8 && (await n("classes")).length === 4 && (await n("fee_payments")).length === 60, "données incomplètes");
  must((await n("parents")).length === (type === "superieur" ? 0 : 60), "parents");
  const slots = await n("timetable_slots"), seen = new Set(slots.map((x) => x.teacher_id + x.weekday + x.starts)); must(seen.size === slots.length && slots.length === 56, "un enseignant a deux cours en même temps");
});
const dir = await open(true); const { school, id, pwd } = made.lycee;
await t("direction : bandeau sur téléphone, avis envoyé depuis une page", async () => {
  await login(dir, id, pwd); await dir.goto(B + "/admin/absences"); await dir.getByText("École d'essai : élèves fictifs").waitFor();
  await dir.getByText("Donner mon avis").click(); await dir.screenshot({ path: out + "/avis-telephone.png" });
  await dir.selectOption("#f-fb_kind", "idee"); await dir.fill("#f-fb_message", "Il manque le nom du parent " + run); await dir.getByRole("button", { name: "Envoyer mon avis" }).click(); await dir.getByText("Merci ! Votre avis est transmis").waitFor();
  must(await dir.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement");
});
await t("direction : les pages principales s'ouvrent avec les données fictives", async () => {
  for (const [x, w] of [["", "Bonjour"], ["/eleves", "60 élève"], ["/finances", "FCFA"], ["/notes", "Mathématiques"], ["/emplois-du-temps", "Salle"], ["/suivi", "suivre"], ["/bulletins", "Bulletins"], ["/dossiers", "ossier"], ["/documents", "ertificat"]]) {
    const r = await dir.goto(B + "/admin" + x); must(r.status() === 200, x + r.status()); must((await dir.locator("main").innerText()).includes(w), `${x} : « ${w} » absent`); }
});
await t("super admin : lit l'avis avec la page, le marque comme traité", async () => {
  await sup.goto(B + "/super-admin/beta"); const li = sup.locator("li.card", { hasText: run }); await li.getByText("/admin/absences").waitFor(); await sup.screenshot({ path: out + "/super-admin.png" });
  await li.getByRole("button", { name: "Marquer comme traité" }).click(); await li.waitFor({ state: "detached" });
});
await t("base : la direction ne lit pas les avis, ne remplit rien, et une école réelle ne peut pas être remplie", async () => {
  const tok = async (email, password) => (await (await fetch(API + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: ANON, "content-type": "application/json" }, body: JSON.stringify({ email, password }) })).json()).access_token;
  const as = (k) => async (path, body) => { const r = await fetch(API + "/rest/v1/" + path, { method: body ? "POST" : "GET", headers: { apikey: ANON, authorization: "Bearer " + k, "content-type": "application/json" }, body: body && JSON.stringify(body) }); const x = await r.text(); return { ok: r.ok, data: x ? JSON.parse(x) : null }; };
  const chef = as(await tok(`chef-blyc-${run.toLowerCase()}${D}`, pwd)), s = as(await tok(mail, PWD));
  must((await chef("beta_feedback?select=id")).data.length === 0, "avis lisibles");
  must(!(await chef("rpc/fill_beta_school", { p_school: school })).ok, "remplissage par la direction");
  must(!(await chef("rpc/send_beta_feedback", { p_school: made.college.school, p_kind: "idee", p_message: "intrusion" })).ok, "avis dans une autre école");
  must(!(await s("rpc/fill_beta_school", { p_school: school })).ok, "double remplissage");
  const real = (await rest("/rest/v1/schools", { method: "POST", headers: { ...H, prefer: "return=representation" }, body: JSON.stringify({ name: "Vraie école " + run, code: "V-" + run }) })).data[0];
  must(!(await s("rpc/fill_beta_school", { p_school: real.id })).ok, "école réelle remplie");
  must((await rest(`/rest/v1/schools?id=eq.${real.id}`, { method: "PATCH", body: JSON.stringify({ beta: true }) })).status >= 400, "école réelle marquée bêta");
});
await t("aucune erreur JavaScript", async () => must(!errs.length, errs.slice(0, 3).join(" | ")));
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`); await b.close(); process.exit(ko ? 1 : 0);
