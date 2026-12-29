// Site privé : sans connexion on ne voit que la connexion et la création de compte ; le préfixe de l'identifiant ouvre l'espace ; numéro d'identifiant partout ; pas de parents après le bac.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=../../web/.env.local prive.mjs (données de démonstration + UNIPRO, base locale)
import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-prive", PWD = "Demo2026!", D = "@demo.ecoleconnect.test";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
async function open(mobile = false) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 800 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000); p.on("pageerror", (e) => errs.push(e.message));
  return p;
}
async function login(p, id) {
  await p.goto(B + espace()); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", PWD);
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(espace)?$/.test(u.pathname));
}
const shot = (p, n, full = false) => p.screenshot({ path: `${out}/${n}.png`, fullPage: full });
const text = (p) => p.locator("body").innerText();
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const LEAK = /fonctionnalit|tarif|démo|bulletin|absence|emploi du temps|devoir|note[s ]|\bFCFA/i;

const clean = async (p, u) => { // rien sur le contenu, ni à l'écran ni dans les données envoyées au navigateur
  const html = await p.content(), seen = await text(p);
  must(!LEAK.test(seen), `${u}, texte révélateur : ${seen.match(LEAK)?.[0]}`);
  must(!LEAK.test(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")), u + " page révélatrice");
  must(!LEAK.test((html.match(/<script>self\.__next_f[\s\S]*?<\/script>/g) ?? []).join("")), u + " données révélatrices");
  must(/noindex/.test(html), u + " page référencée"); must(await fits(p), u + " débordement horizontal");
};
const send = async (p, id, pwd = PWD) => { await p.goto(B + "/"); await p.fill("#f-identifier", id); await p.fill("#f-password", pwd); await p.click("button[type=submit]"); return p; };
const BADGE = { "elv-0001": "Espace élève", ETU: "Espace étudiant", "par 0001": "Espace parent/tuteur", PROF: "Espace enseignant", "ADM-LYC-26-001": "Espace administration", "0457": "", "a@b.sn": "" };
for (const mobile of [false, true]) await t(`accueil ${mobile ? "téléphone" : "ordinateur"} : photos, un seul formulaire, l'espace reconnu pendant la saisie`, async () => {
  const p = await open(mobile), kind = mobile ? "telephone" : "ordinateur"; await p.goto(B + "/"); await clean(p, "/");
  must(await p.locator("form").count() === 1 && await p.locator("#f-password").count() === 1, "un seul formulaire attendu");
  const img = await p.locator("[aria-roledescription=carrousel]").boundingBox(), f = await p.locator("form").boundingBox(), go = await p.locator("button[type=submit]").boundingBox();
  must(mobile ? img.y + img.height <= f.y : img.x === 0 && img.x + img.width <= f.x, "photos mal placées");
  must(go.y + go.height <= p.viewportSize().height, "bouton hors de l'écran"); await shot(p, "accueil-" + kind);
  for (const [v, l] of Object.entries(BADGE)) { await p.fill("#f-identifier", v); await p.waitForTimeout(50); must((await p.locator("[role=status]").first().innerText()).trim() === l, `${v} : ${await p.locator("[role=status]").first().innerText()}`); }
  await p.fill("#f-identifier", "PAR-0001-0457"); await p.waitForTimeout(400); await shot(p, "accueil-parent-" + kind); await clean(p, "/");
  await p.getByRole("link", { name: "Créer un compte" }).click(); await p.waitForURL(B + "/compte"); await p.waitForSelector("#f-temp"); await clean(p, "/compte"); await shot(p, "compte-" + kind, mobile);
});
await t("le préfixe ouvre directement l'espace : même numéro pour l'élève et le parent", async () => {
  const [elv, par, prof, adm, plt] = await Promise.all(["eleve.awa", "parent.diop", "prof.maths", "proviseur", "superadmin"].map(ident));
  console.log("    ", elv, par, prof, adm, plt.replace(/\d/g, "x"));
  must(/^ELV-\d{4}-/.test(elv) && /^PAR-\d{4}-/.test(par) && /^PROF-\d{4}-\d+$/.test(prof) && /^ADM-LYC-\d\d-\d{3}/.test(adm), "format");
  const go = async (id, path) => { const p = await send(await open(true), id); await p.waitForURL((u) => u.pathname === path); return p; };
  await go(elv, "/eleve"); await go(elv.replace("ELV", "PAR"), "/parent"); await go(prof.toLowerCase().replaceAll("-", " "), "/enseignant"); await go(adm, "/admin"); await go(plt, "/super-admin");
  let p = await open(true);
  for (const [id, msg] of [[elv.replace("ELV-", ""), "Saisissez l'identifiant complet"], ["prof.maths" + D, "On se connecte avec un identifiant"], ["ELV-0000-1", "Identifiant ou mot de passe incorrect"]]) { await send(p, id); await p.waitForSelector("text=" + msg); if (msg.startsWith("On se")) await shot(p, "email-refuse-telephone"); }
  await send(p, par, "faux"); await p.waitForSelector("text=Identifiant ou mot de passe incorrect"); await p.goto(B + "/espace"); must(new URL(p.url()).pathname === "/", "connecté");
});
// Comptes hors démonstration (la démo interdit d'en créer) : un Super Admin d'essai, uniquement sur la base locale.
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY, API = process.env.NEXT_PUBLIC_SUPABASE_URL;
await t("parcours complet : demande d'établissement, validation, direction, puis élève ou étudiant", async () => {
  must(KEY && /127\.0\.0\.1|localhost/.test(API), "lancer avec --env-file=web/.env.local (base locale uniquement)");
  const h = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" }, st = Date.now(), boss = `super.${st}@exemple.test`, NEW = "Nouveau2026";
  const u = await (await fetch(API + "/auth/v1/admin/users", { method: "POST", headers: h, body: JSON.stringify({ email: boss, password: PWD, email_confirm: true, user_metadata: { full_name: "Super Essai" } }) })).json();
  must((await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ is_super_admin: true }) })).ok, "super admin d'essai");
  // Compte d'avant les identifiants : l'e-mail marche encore une fois et la page donne le nouvel identifiant.
  await fetch(`${API}/rest/v1/profiles?id=eq.${u.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ legacy_login: true }) });
  // Comme le compte de la personne : à la fois plateforme et administration d'un établissement
  const [own] = await (await fetch(API + "/rest/v1/schools", { method: "POST", headers: { ...h, Prefer: "return=representation" }, body: JSON.stringify({ name: "Mon école " + st, code: "M" + String(st).slice(-8), school_type: "lycee" }) })).json();
  must((await fetch(API + "/rest/v1/memberships", { method: "POST", headers: h, body: JSON.stringify({ school_id: own.id, user_id: u.id, role: "admin" }) })).ok, "accès direction");
  let s = await send(await open(true), boss); await s.waitForURL(/mon-identifiant/); const both = await text(s), plt = both.match(/PLT-\d{5}/)?.[0], mine = both.match(/ADM-LYC-\d\d-\d{3,4}/)?.[0]; must(plt && mine, "identifiants PLT et ADM"); must(await fits(s), "débordement");
  await shot(s, "mon-identifiant-telephone"); s = await send(await open(), mine); await s.waitForURL((x) => x.pathname.startsWith("/admin")); await s.waitForLoadState("networkidle"); must((await text(s)).includes("Mon école"), "mauvais établissement");
  s = await send(await open(), plt); await s.waitForURL(/super-admin$/);
  const old = await send(await open(), boss); await old.waitForSelector("text=On se connecte avec un identifiant");
  const create = async (p, id, tmp) => { await p.goto(B + "/compte"); for (const [k, v] of [["identifier", id], ["temp", tmp], ["password", NEW], ["confirm", NEW]]) await p.fill("#f-" + k, v); await p.click("button[type=submit]"); };
  const secret = async (p) => { await p.waitForSelector("code"); return (await p.locator("code").first().innerText()).trim(); };
  for (const [type, tag, mark] of [["lycee", "LYC", "ELV"], ["superieur", "SUP", "ETU"]]) {
    const p = await open(true), name = `Essai ${type} ${st}`, mail = `direction.${type}.${st}@exemple.test`, n = `ESSAI-${type.slice(0, 3)}-${st}`.toUpperCase();
    await p.goto(B + "/compte"); await p.click("a[href='/nouvel-etablissement']"); await p.waitForSelector("#f-school_name"); await clean(p, "/nouvel-etablissement");
    await shot(p, "nouvel-etablissement-telephone", true);
    await p.click("button[type=submit]"); await p.waitForSelector("text=Votre accord est nécessaire");
    for (const [k, v] of [["school_name", name], ["city", "Dakar"], ["contact_name", "Test Direction"], ["phone", "+221 77 000 00 00"], ["email", mail]]) await p.fill("#f-" + k, v);
    await p.selectOption("#f-school_type", type); await p.check("[name=consent]"); await p.click("button[type=submit]"); await p.waitForSelector("text=Votre demande est enregistrée");
    await create(p, mail, "rien12345"); await p.waitForSelector("text=On se connecte avec un identifiant"); // rien n'est ouvert avant la validation
    await s.goto(B + "/super-admin/demandes"); await s.click(`text=${name}`); await s.waitForURL(/demandes\/[0-9a-f-]{36}/);
    await s.fill("#f-code", type[0].toUpperCase() + String(st).slice(-8)); await s.locator("button", { hasText: "Créer l'établissement" }).click();
    const pwdAdm = await secret(s), adm = (await text(s)).match(new RegExp(`ADM-${tag}-\\d\\d-\\d{3,4}`))?.[0]; must(adm, "identifiant ADM absent"); await create(p, adm, pwdAdm); await p.waitForURL((u) => /^\/admin(\/|$)/.test(u.pathname)); await p.waitForLoadState("networkidle"); must((await text(p)).includes(name), "mauvais établissement");
    await p.goto(B + "/admin/eleves/nouveau"); await p.fill("#f-matricule", n); await p.fill("#f-last_name", "Essai"); await p.fill("#f-first_name", "Compte"); await p.fill("#f-birth_date", "2000-01-01"); // majeur : pour les mineurs, voir mineurs.mjs
    await p.locator("main form button[type=submit]").last().click(); await p.waitForURL(/eleves\/[0-9a-f-]{36}/);
    await p.getByRole("button", { name: "Créer le compte" }).first().click(); const temp = await secret(p);
    const no = (await text(p)).match(new RegExp(`${mark}-\\d{4}-${n}`))?.[0]; must(no, `identifiant ${mark} absent`);
    const e = await open(true); await create(e, no, "faux12345"); await e.waitForSelector("text=provisoire incorrect");
    await create(e, no.replace(mark, "PAR"), temp); await e.waitForSelector("text=provisoire incorrect"); // l'élève n'entre jamais côté parent
    await create(e, no, temp); await e.waitForURL(/\/eleve$/); must(await e.getByText(no).filter({ visible: true }).count() > 0, "identifiant absent");
    const q = await send(await open(true), no, NEW); await q.waitForURL(/\/eleve$/);
  }
});
await t("toutes les autres adresses renvoient à la connexion", async () => {
  const c = await b.newContext(); const list = ["/presentation", "/fonctionnalites", "/fonctionnalites/notes", "/pour-qui", "/pour-qui/parents", "/tarifs", "/demo", "/services", "/securite", "/a-propos", "/contact", "/espaces", "/espaces/parent", "/activation", "/connexion", "/connexion/eleve", "/inscription", "/inscription/ecole", "/admin", "/eleve", "/parent", "/super-admin", "/bienvenue", "/site/parent.jpg", "/site/tour/parent-accueil.jpg", "/page-inconnue"];
  for (const u of list) { const r = await c.request.get(B + u); must(new URL(r.url()).pathname === "/", `${u} ouvre ${r.url()}`); }
  for (const u of ["/mot-de-passe-oublie", "/compte", "/nouvel-etablissement", "/manifest.webmanifest"]) { const r = await c.request.get(B + u); must(r.ok() && r.url() === B + u, `${u} devrait rester ouvert`); const s = (await r.text()).replace(/<script[\s\S]*?<\/script>/g, ""); must(!LEAK.test(s), `${u} révèle : ${s.match(LEAK)?.[0]}`); }
});
await t("un compte d'école n'ouvre pas la présentation commerciale", async () => {
  const p = await open(); await login(p, "parent.diop" + D); await p.goto(B + "/tarifs"); must(new URL(p.url()).pathname === "/parent", p.url());
});
const no = await ident("eleve.awa"), num = no.replace(/^ELV-\d{4}-/, "");
await t("mauvais mot de passe refusé sans effacer la saisie, puis entrée", async () => {
  const p = await send(await open(), no, "faux");
  await p.waitForSelector("text=Identifiant ou mot de passe incorrect"); must(await p.inputValue("#f-identifier") === no, "saisie effacée");
  await p.fill("#f-password", PWD); await p.click("button[type=submit]"); await p.waitForURL(/\/eleve$/);
});
for (const mobile of [false, true]) await t(`numéro visible sur chaque page de l'élève (${mobile ? "téléphone" : "ordinateur"})`, async () => {
  const p = await open(mobile); await login(p, no.toLowerCase());
  for (const u of ["", "/notes", "/bulletins", "/emploi-du-temps", "/travail-a-distance", "/cours-en-ligne", "/vie-scolaire", "/informations"]) {
    await p.goto(B + "/eleve" + u); must(await p.getByText(no).filter({ visible: true }).count() > 0, "absent de /eleve" + u); must(await fits(p), "débordement /eleve" + u);
  }
  await p.goto(B + "/eleve/travail-a-distance"); must((await text(p)).includes(`Copie de Awa DIOP · N° ${num}`), "numéro absent de la copie"); await shot(p, `devoirs-${mobile ? "telephone" : "ordinateur"}`);
});
await t("numéro visible chez le parent, l'enseignant et l'administration", async () => {
  const [pa, pr, ad] = await Promise.all([open(true), open(), open()]);
  await Promise.all([login(pa, "parent.diop"), login(pr, "prof.maths"), login(ad, "proviseur" + D)]);
  for (const u of ["", "/notes", "/bulletins", "/travail-a-distance", "/vie-scolaire", "/finances"]) { await pa.goto(B + "/parent" + u); must(/N° \S+-\d/.test(await text(pa)), "/parent" + u); must(await fits(pa), "débordement /parent" + u); }
  await shot(pa, "parent-telephone");
  for (const u of ["/appel", "/bulletins"]) { await pr.goto(B + "/enseignant" + u); must(/N° \S+-\d/.test(await text(pr)), "/enseignant" + u); }
  await pr.goto(B + "/enseignant/notes"); await pr.locator("main a[href^='/enseignant/notes/']").first().click(); await pr.waitForURL(/notes\/[0-9a-f-]{36}/); must(/N° \S+-\d/.test(await text(pr)), "saisie des notes"); await shot(pr, "saisie-notes");
  await pr.goto(B + "/enseignant/travail-a-distance"); await pr.locator("main a[href^='/enseignant/travail-a-distance/']").first().click(); await pr.waitForURL(/distance\/[0-9a-f-]{36}/); must(/N° \S+-\d/.test(await text(pr)), "copies rendues"); await shot(pr, "copies-rendues");
  for (const u of ["/bulletins", "/parents", "/absences?filtre=toutes"]) { await ad.goto(B + "/admin" + u); must(/N° \S+-\d/.test(await text(ad)), "/admin" + u); }
  must(await ad.locator("aside a[href='/admin/parents']").count() === 1, "au lycée, le menu Parents doit rester");
});
await t("université : aucun espace ni mention de parent", async () => {
  const [ad, pr, et] = await Promise.all([open(), open(), open(true)]);
  await Promise.all([login(ad, "unipro.direction"), login(pr, "unipro.enseignant"), login(et, "unipro.etudiant")]);
  const none = async (p, u) => { await p.goto(B + u); const s = await text(p); must(!/parent|famille|tuteur/i.test(s), `${u} : ${s.match(/.*(parent|famille|tuteur).*/i)?.[0]}`); };
  await ad.goto(B + "/admin/parents"); must(new URL(ad.url()).pathname === "/admin", "page Parents ouverte");
  await ad.goto(B + "/admin/eleves"); const st = await ad.locator("main table a[href^='/admin/eleves/']").first().getAttribute("href");
  for (const u of ["", "/acces", "/bulletins", "/absences", "/communication", "/messages", "/finances", "/emplois-du-temps", "/classes", "/configuration?etape=9"]) await none(ad, "/admin" + u);
  await none(ad, st); await shot(ad, "fiche-etudiant");
  for (const u of ["", "/appel", "/notes", "/bulletins", "/messages"]) await none(pr, "/enseignant" + u);
  for (const u of ["", "/notes", "/vie-scolaire", "/finances", "/messages", "/travail-a-distance", "/informations"]) await none(et, "/eleve" + u);
  await et.goto(B + "/eleve"); await shot(et, "etudiant-telephone");
  must(await et.getByText(/ETU-[LMDF]-\d{4}-/).filter({ visible: true }).count() > 0, "cycle absent de l'identifiant");
  await ad.goto(B + "/admin/parametres"); must((await ad.getByLabel("Cycle de Master 1").inputValue()) === "M" && (await ad.getByLabel("Cycle de Licence 1").inputValue()) === "L", "cycles des niveaux"); must(await fits(ad), "débordement"); await shot(ad, "cycles-parametres", true);
  await ad.goto(B + "/admin/utilisateurs"); await shot(ad, "utilisateurs");
});
await t("Super Admin : la présentation reste consultable depuis le menu", async () => {
  const p = await open(); await login(p, "superadmin" + D); await p.click("aside a[href='/presentation']"); await p.waitForURL(/presentation$/);
  for (const u of ["/fonctionnalites", "/pour-qui/parents", "/tarifs", "/demo", "/services", "/securite", "/a-propos", "/contact"]) { const r = await p.goto(B + u); must(r.ok() && new URL(p.url()).pathname === u, u); }
  const dead = await p.context().request.get(B + "/site/parent.jpg"); must(/image/.test(dead.headers()["content-type"]), "captures fermées au Super Admin");
  await p.goto(B + "/presentation"); must(await p.locator("a[href^='/espaces'], a[href^='/inscription'], a[href='/connexion']").count() === 0, "ancien lien");
});
await b.close();
if (errs.length) console.log("Erreurs navigateur :", [...new Set(errs)]);
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko || errs.length ? 1 : 0);
