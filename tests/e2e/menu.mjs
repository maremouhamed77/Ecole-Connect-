// Menu latéral : sections visibles, repliables une par une ou toutes ensemble, choix gardé par compte.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/menu.mjs
// (base locale, données de démonstration : reset_demo_school())
import { ident, logout, profileButton } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-menu";
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
const signIn = async (p, id) => {
  await p.goto(B); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); await p.waitForLoadState("networkidle");
};
const open = async (mobile) => {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  return p;
};
const menu = (p, box = "aside") => p.locator(box).getByRole("navigation", { name: "Menu" });
const sec = (p, name, box) => menu(p, box).getByRole("button", { name });
const links = (p, box) => menu(p, box).getByRole("link").count(); // seulement les liens visibles
const shot = async (p, n) => { await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${n}.png` }); };

const p = await open(); await signIn(p, "proviseur");
await t("première visite : seulement le tableau de bord et les titres de section", async () => {
  must(await links(p) === 1, "liens visibles : " + await links(p));
  must(await menu(p).locator("button[aria-expanded]:visible").count() === 6, "6 sections attendues");
  await shot(p, "1-tout-reduit");
});
await t("un clic déroule une section, les autres restent réduites, un second la réduit", async () => {
  await sec(p, /Établissement/).click(); must(await links(p) === 6, "liens : " + await links(p));
  await sec(p, /À traiter/).click(); await shot(p, "2-deux-sections");
  await sec(p, /À traiter/).click(); must(await links(p) === 6, "liens : " + await links(p));
});
await t("le choix est gardé après rechargement, dès le HTML du serveur", async () => {
  await p.reload(); await p.waitForLoadState("networkidle"); must(await links(p) === 6, "liens : " + await links(p));
  const html = await (await p.request.get(B + "/admin")).text();
  must(/aria-expanded="true"[^>]*>(?:(?!<\/button>).)*Établissement/.test(html), "section fermée dans le HTML du serveur");
});
await t("la page ouverte est surlignée, et rappelée sous le titre quand la section est réduite", async () => {
  await menu(p).getByRole("link", { name: "Classes" }).click(); await p.waitForURL("**/admin/classes");
  await menu(p).locator('a[aria-current="page"]', { hasText: "Classes" }).waitFor();
  await sec(p, "Tout réduire").click(); must(await links(p) === 1, "liens : " + await links(p));
  must(/Classes/.test(await sec(p, /Établissement/).innerText()), "page ouverte non rappelée"); await shot(p, "3-page-rappelee");
});
await t("une couleur par section, et un léger agrandissement au survol sans rien couper", async () => {
  const heads = menu(p).locator("button[aria-expanded]:visible"), colors = await heads.evaluateAll((bs) => bs.map((x) => getComputedStyle(x).borderLeftColor));
  must(new Set(colors).size === 6, "couleurs : " + colors);
  const h = sec(p, /Vie scolaire/), w = (await h.boundingBox()).width; await h.hover(); await p.waitForTimeout(400);
  must((await h.boundingBox()).width > w * 1.03, "pas d'agrandissement");
  must(await menu(p).evaluate((n) => { const m = n.closest("[data-menu]"); return m.scrollWidth <= m.clientWidth; }), "le menu défile de côté"); await shot(p, "9-survol");
  await p.mouse.move(700, 500);
});
await t("« Tout réduire » tient après rechargement ; « Tout dérouler » montre tout", async () => {
  await p.reload(); await p.waitForLoadState("networkidle"); must(await links(p) === 1, "liens : " + await links(p));
  await sec(p, "Tout dérouler").click(); must(await links(p) >= 24, "liens : " + await links(p)); await shot(p, "4-tout-deroule");
});
await t("ouvrir la dernière section l'amène en vue", async () => {
  await sec(p, /^Administration/).click(); await sec(p, /^Administration/).click();
  must(await menu(p).getByRole("link", { name: "Assistance" }).evaluate((a) => a.getBoundingClientRect().bottom <= a.closest("[data-menu]").getBoundingClientRect().bottom + 1), "la section dépasse du menu");
  must(await sec(p, "Tout réduire").evaluate((x) => x.getBoundingClientRect().top >= x.closest("[data-menu]").getBoundingClientRect().top - 1), "« Tout réduire » hors de vue");
});
await t("un autre compte sur le même ordinateur a son propre menu", async () => {
  await logout(p); await p.waitForURL((u) => u.pathname === "/");
  await signIn(p, "secretariat"); must(await links(p) === 1, "liens : " + await links(p));
});
await t("téléphone : replier ne ferme pas le menu", async () => {
  const m = await open(true); await signIn(m, "proviseur"); await m.locator("header summary").click();
  await shot(m, "5-telephone-reduit");
  await sec(m, /Vie scolaire/, "header").tap(); must(await links(m, "header") >= 5, "section non déroulée"); await shot(m, "6-telephone-section");
  const all = menu(m, "header").getByRole("button", { name: /^Tout/ });
  const box = await all.locator("svg").boundingBox(); await m.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); await m.waitForTimeout(300);
  must(await m.locator("header details").evaluate((d) => d.open), "menu refermé"); must(await links(m, "header") === 1, "non réduit");
});
await t("profil en haut à droite : infos, mot de passe, déconnexion ; plus rien de personnel dans le panneau", async () => {
  for (const [id, mobile] of [["proviseur", false], ["proviseur", true], ["parent.diop", false], ["eleve.awa", true]]) {
    const q = await open(mobile); await signIn(q, id); const no = await ident(id), bt = profileButton(q), r = await bt.boundingBox();
    must(r.x + r.width > q.viewportSize().width - 60 && r.y < 90, id + " : bouton mal placé");
    must(!(await q.locator("aside").textContent()).includes(no), id + " : identifiant dans le panneau");
    must(await q.locator("aside").getByText(/déconnecter|Changer d'espace/).count() === 0, id + " : déconnexion dans le panneau");
    await bt.click(); await q.getByRole("button", { name: "Se déconnecter" }).filter({ visible: true }).waitFor();
    await q.getByText(no, { exact: true }).filter({ visible: true }).last().waitFor(); await shot(q, `8-profil-${id}-${mobile ? "tel" : "ordi"}`);
    await q.keyboard.press("Escape"); must(await bt.getAttribute("aria-expanded") === "false", "Échap ne ferme pas");
    await bt.click(); await q.mouse.click(300, 700); must(await bt.getAttribute("aria-expanded") === "false", "un clic ailleurs ne ferme pas");
    await q.goto(B + "/profil"); await bt.click(); await q.getByRole("link", { name: "Mon profil et mot de passe" }).filter({ visible: true }).click(); must(await bt.getAttribute("aria-expanded") === "false", "reste ouvert");
  }
});
await t("autres espaces : tout est ouvert au départ, et repliable", async () => {
  for (const id of ["prof.maths", "parent.diop", "eleve.awa"]) {
    const e = await open(); await signIn(e, id); const n = await links(e); must(n > 6, id + " liens : " + n);
    await sec(e, "Tout réduire").click(); must(await links(e) < n, id + " non réduit"); if (id === "parent.diop") await shot(e, "7-parent");
  }
});
await t("aucune erreur dans la console", async () => { if (errs.length) throw new Error([...new Set(errs)].slice(0, 3).join(" | ")); });
console.log(`${ok} réussis, ${ko} échoués`); await b.close(); process.exit(ko ? 1 : 0);
