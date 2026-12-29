// Affichage clair (par défaut) et sombre (au choix) : réglage, mémoire, lisibilité des textes dans tous les espaces.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/affichage.mjs
// (base locale, après seed-demo, seed-unipro et reset_demo_school())
import { ident, logout, profileButton } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-affichage";
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message); } };
const must = (c, m) => { if (!c) throw new Error(m); };
const open = async (theme, mobile) => {
  const c = await b.newContext({ reducedMotion: "reduce", viewport: mobile ? { width: 390, height: 844 } : { width: 1360, height: 860 }, ...(mobile && { isMobile: true, hasTouch: true }) });
  if (theme === "dark") await c.addCookies([{ name: "ec_theme", value: "dark", url: B }]);
  const p = await c.newPage(); p.setDefaultTimeout(20000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && /hydrat/i.test(m.text())) errs.push(m.text()); });
  return p;
};
const signIn = async (p, id) => {
  await p.goto(B); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); await p.waitForLoadState("networkidle");
};
const bg = (p) => p.evaluate(() => { const m = document.querySelector(".app"); return getComputedStyle(m).backgroundColor; });
const LIGHT = "rgb(248, 251, 255)", DARK = "rgb(7, 14, 36)";

// Contraste de chaque texte visible avec le fond qui est derrière lui (les textes posés sur une photo ou un dégradé sont ignorés).
const contrasts = (p) => p.evaluate(() => {
  const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, u) => a.slice(0, 3).map((v, i) => v * a[3] + u[i] * (1 - a[3]));
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const bad = new Map(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, el = n.parentElement; if (!n.data.trim() || !el || el.closest("script,style,noscript,option,[aria-hidden=true],:disabled")) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect(); if (r.width < 3 || r.height < 3) continue;
    const layers = []; let skip = false, e = el;
    for (; e; e = e.parentElement) {
      const s = getComputedStyle(e), c = rgba(s.backgroundColor); if (s.backgroundImage !== "none" && !e.matches(".app,.app *:has(main)")) { skip = !e.classList.contains("app"); break; }
      layers.push(c); if (c[3] === 1) break;
    }
    if (skip) continue;
    let base = [255, 255, 255]; for (const l of layers.reverse()) base = over(l, base);
    const s = getComputedStyle(el), fg = over(rgba(s.color), base), [x, y] = [lum(fg), lum(base)].sort((a, c) => c - a), k = (x + 0.05) / (y + 0.05);
    const big = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.6 && +s.fontWeight >= 700);
    if (k < (big ? 3 : 4.5)) bad.set(el.className + "|" + s.color, `${k.toFixed(2)} « ${n.data.trim().slice(0, 40)} » [${String(el.className).slice(0, 90)}]`);
  }
  return [...bad.values()];
});

const PAGES = {
  proviseur: ["", "/suivi", "/impayes", "/dossiers", "/documents", "/heures", "/eleves", "/enseignants", "/parents", "/classes", "/matieres", "/emplois-du-temps", "/notes", "/bulletins", "/absences", "/evaluations", "/vie-ecole", "/messages", "/communication", "/finances", "/cours-en-ligne", "/travail-a-distance", "/configuration", "/acces", "/utilisateurs", "/parametres", "/journal", "/abonnement", "/assistance"].map((x) => "/admin" + x),
  "prof.maths": ["", "/emploi-du-temps", "/appel", "/notes", "/bulletins", "/messages", "/vie-ecole", "/cours-en-ligne", "/travail-a-distance"].map((x) => "/enseignant" + x),
  "parent.diop": ["", "/vie-ecole", "/notes", "/bulletins", "/emploi-du-temps", "/travail-a-distance", "/cours-en-ligne", "/vie-scolaire", "/messages", "/informations", "/finances"].map((x) => "/parent" + x),
  "eleve.awa": ["", "/vie-ecole", "/notes", "/bulletins", "/emploi-du-temps", "/travail-a-distance", "/cours-en-ligne", "/vie-scolaire", "/informations"].map((x) => "/eleve" + x),
  superadmin: ["", "/demandes", "/etablissements", "/factures", "/abonnements", "/assistance", "/acces-support", "/journal"].map((x) => "/super-admin" + x),
  "unipro.direction": ["/admin", "/admin/parametres", "/admin/eleves", "/profil"],
};
const only = process.env.SEUL; // SEUL=reglage : sans la revue de toutes les pages
if (only !== "reglage") await Promise.all(["light", "dark"].flatMap((theme) => Object.entries(PAGES).map(([who, pages]) => t(`${theme === "dark" ? "sombre" : "clair"}, ${who} : textes lisibles sur ${pages.length} pages`, async () => {
  const p = await open(theme, who === "parent.diop" || who === "eleve.awa"), all = []; await signIn(p, who);
  for (const u of pages) {
    const r = await p.goto(B + u); if (r.status() >= 400) all.push(`${u} : ${r.status()}`);
    await p.waitForTimeout(250);
    must(await bg(p) === (theme === "dark" ? DARK : LIGHT), u + " : fond " + await bg(p));
    for (const c of await contrasts(p)) all.push(`${u} : ${c}`);
    await p.screenshot({ path: `${out}/${theme}-${who}${u.replaceAll("/", "_")}.png`, fullPage: true });
  }
  await p.context().close();
  must(!all.length, all.length + " texte(s) peu lisible(s)\n      " + all.join("\n      "));
}))));

const p = await open();
await t("connexion et création de compte : claires sans rien choisir, textes lisibles", async () => {
  for (const u of ["/", "/compte", "/nouvel-etablissement", "/mot-de-passe-oublie"]) {
    await p.goto(B + u); must(await bg(p) === "rgb(255, 255, 255)", u + " : " + await bg(p)); const c = await contrasts(p); must(!c.length, u + " " + c.join(" ; "));
    await p.screenshot({ path: `${out}/public${u.replaceAll("/", "_")}.png` });
  }
});
await t("Paramètres > Affichage : « Sombre » s'applique tout de suite, puis dès le HTML du serveur", async () => {
  await signIn(p, "proviseur"); await p.goto(B + "/admin/parametres");
  must(await p.getByRole("radio", { name: "Clair" }).isChecked(), "« Clair » devrait être choisi");
  await p.locator("#affichage label", { hasText: "Sombre" }).click(); must(await bg(p) === DARK, "toujours clair");
  must(/data-theme="dark"/.test(await (await p.request.get(B + "/admin")).text()), "le serveur ne connaît pas le choix");
  await p.goto(B + "/admin/eleves"); must(await bg(p) === DARK, "perdu à la page suivante");
});
await t("menu de profil : l'interrupteur suit le même réglage que les paramètres", async () => {
  await p.goto(B + "/admin/parametres"); await profileButton(p).click();
  const sw = p.getByRole("switch", { name: "Mode sombre" }).filter({ visible: true }); must(await sw.getAttribute("aria-checked") === "true", "éteint");
  await sw.click(); must(await bg(p) === LIGHT, "toujours sombre"); must(await p.getByRole("radio", { name: "Clair" }).isChecked(), "paramètres non suivis");
  await sw.click(); await p.keyboard.press("Escape");
});
await t("le choix reste après la déconnexion, sur la page de connexion aussi", async () => {
  await logout(p); await p.waitForURL((u) => u.pathname === "/"); must(await bg(p) === DARK, "revenu en clair");
  const c = await contrasts(p); must(!c.length, c.join(" ; ")); await p.screenshot({ path: `${out}/public-sombre.png` });
});
await t("Mon profil : le réglage existe pour un parent, sur téléphone", async () => {
  const q = await open("light", true); await signIn(q, "parent.diop"); await q.goto(B + "/profil");
  await q.locator("#affichage label", { hasText: "Sombre" }).tap(); must(await bg(q) === DARK, "toujours clair");
});
await t("aucune erreur dans le navigateur", async () => must(!errs.length, [...new Set(errs)].slice(0, 5).join(" | ")));
await b.close();
console.log(`\n${ok} réussis, ${ko} échoués`);
process.exit(ko ? 1 : 0);
