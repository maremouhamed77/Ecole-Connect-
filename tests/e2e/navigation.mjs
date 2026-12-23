// Déconnexion en un geste et boutons « Retour », pour chaque profil, téléphone et ordinateur.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node navigation.mjs (données de démonstration, base locale)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-navigation";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
const at = (p, path) => p.waitForURL((u) => u.pathname + u.search === path);
async function open(mobile) {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 800 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errs.push(e.message));
  return p;
}
async function login(p, id) {
  await p.goto(B + "/connexion"); await p.fill("#f-identifier", `${id}@demo.ecoleconnect.test`); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => !/^\/(connexion|espace)$/.test(u.pathname));
}
const back = (p) => p.locator("main").getByRole("button", { name: "Retour", exact: true });
const visibleLogout = (p) => p.getByRole("button", { name: /^(Se déconnecter|Déconnexion)$/ }).filter({ visible: true }).first();
const ROLES = [["proviseur", "/admin", "/admin/journal"], ["prof.maths", "/enseignant", "/enseignant/notes"], ["parent.diop", "/parent", "/parent/notes"], ["eleve.awa", "/eleve", "/eleve/notes"], ["superadmin", "/super-admin", "/super-admin/journal"]];

for (const mobile of [true, false]) await Promise.all(ROLES.map(([id, home, page]) => t(`${id} ${mobile ? "téléphone" : "ordinateur"} : retour puis déconnexion en un geste`, async () => {
  const p = await open(mobile), tag = `${id}-${mobile ? "tel" : "ordi"}`;
  await login(p, id); await at(p, home);
  must(await back(p).count() === 0, "Retour affiché sur l'accueil");
  await p.goto(B + page); await p.waitForLoadState("networkidle");
  await p.evaluate(() => window.scrollTo(0, 600));
  const v = p.viewportSize(), r = await back(p).boundingBox(), l = await visibleLogout(p).boundingBox();
  must(r && r.y >= 0 && r.y + r.height <= v.height, "Retour hors de l'écran après défilement");
  must(l && l.y >= 0 && l.y + l.height <= v.height && l.x + l.width <= v.width, "Déconnexion hors de l'écran");
  must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement horizontal");
  await p.evaluate(() => window.scrollTo(0, 0)); await p.screenshot({ path: `${out}/${tag}.png` });
  await back(p).click(); await at(p, home);
  await visibleLogout(p).click(); await at(p, "/connexion?deconnecte=1");
  await p.waitForSelector("text=Vous êtes déconnecté"); await p.screenshot({ path: `${out}/${tag}-sortie.png` });
  await p.goto(B + home); must(new URL(p.url()).pathname === "/connexion", "session encore ouverte");
  await p.context().close();
})));

await t("retour vers la liste avec ses filtres", async () => {
  const p = await open(false); await login(p, "proviseur");
  await p.click("aside a[href='/admin/eleves']"); await at(p, "/admin/eleves");
  await p.goto(B + "/admin/eleves?q=diop"); await p.waitForLoadState("networkidle");
  await p.locator("main table a[href^='/admin/eleves/']").first().click();
  await p.waitForURL(/eleves\/[0-9a-f-]{36}/); await back(p).click(); await at(p, "/admin/eleves?q=diop");
  await back(p).click(); await at(p, "/admin");
});
await t("deux niveaux de retour, sans tourner en rond", async () => {
  const p = await open(true); await login(p, "parent.diop");
  await p.click("nav[aria-label='Navigation rapide'] a[href='/parent/notes']"); await at(p, "/parent/notes");
  await p.click("nav[aria-label='Navigation rapide'] a[href='/parent/informations']"); await at(p, "/parent/informations");
  await back(p).click(); await at(p, "/parent/notes"); await back(p).click(); await at(p, "/parent");
});
await t("se déconnecter d'un appareil laisse l'autre connecté", async () => {
  const [x, y] = [await open(true), await open(false)]; await login(x, "parent.diop"); await login(y, "parent.diop");
  await visibleLogout(x).click(); await at(x, "/connexion?deconnecte=1");
  await y.waitForTimeout(500); await y.reload(); must(new URL(y.url()).pathname === "/parent", "l'autre appareil a été déconnecté");
});
await t("site public : bouton Retour en haut, absent de l'accueil", async () => {
  const p = await open(true); const h = p.locator("header").getByRole("button", { name: "Retour", exact: true });
  await p.goto(B + "/"); await p.waitForLoadState("networkidle"); must(await h.count() === 0, "Retour sur l'accueil");
  await p.click("nav[aria-label='Navigation rapide'] a[href='/tarifs']"); await at(p, "/tarifs");
  must(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "débordement horizontal");
  await p.screenshot({ path: `${out}/site.png` }); await h.click(); await at(p, "/");
  await p.goto(B + "/espaces/parent"); await h.click(); await at(p, "/espaces");
});
await b.close();
if (errs.length) console.log("Erreurs navigateur :", [...new Set(errs)]);
console.log(`${ok} réussis, ${ko} échecs`); process.exit(ko || errs.length ? 1 : 0);
