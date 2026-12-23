import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
const B = "http://localhost:3000";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (name, fn) => { try { await fn(); ok++; console.log("  ✓", name); } catch (e) { ko++; console.log("  ✗", name, e.message.split("\n")[0]); } };
async function login(p, id) { await p.goto(B + espace(id)); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!"); await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); }
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on("pageerror", (e) => errs.push(e.message));
// Logo de test générique (deux carrés de couleur), fabriqué dans le navigateur
await p.setContent(`<div id=l style="width:200px;height:200px;display:flex"><div style="flex:1;background:#B91C1C"></div><div style="flex:1;background:#14213D"></div></div>`);
await p.locator("#l").screenshot({ path: "/tmp/test-logo.png" });
await login(p, "admin2@demo.ecoleconnect.test");
await t("éditeur d'identité visible", async () => { await p.goto(B + "/admin/parametres"); await p.waitForSelector("text=Identité visuelle"); });
await t("couleurs proposées depuis le logo", async () => {
  await p.setInputFiles("[data-testid=logo-file]", "/tmp/test-logo.png");
  await p.waitForSelector("text=Couleurs trouvées dans le logo");
  const v = await p.inputValue("#f-brand_primary");
  if (!/^#[0-9A-F]{6}$/.test(v) || v === "#2563EB") throw new Error("couleur principale non proposée : " + v);
});
await t("couleur invalide refusée", async () => {
  const keep = await p.inputValue("#f-brand_primary");
  await p.fill("#f-brand_primary", "rouge"); await p.click("button:has-text(\"Enregistrer l'identité visuelle\")");
  await p.waitForSelector("text=Couleur au format #RRGGBB");
  await p.fill("#f-brand_primary", keep);
});
await t("enregistrement + logo dans le menu", async () => {
  await p.click("button:has-text(\"Enregistrer l'identité visuelle\")");
  await p.waitForSelector("text=Identité visuelle enregistrée");
  await p.goto(B + "/admin"); await p.waitForSelector("aside img[src^='/logo/']");
  const c = await p.$eval("div.min-h-dvh", (d) => getComputedStyle(d).getPropertyValue("--color-electric"));
  if (!c || c.trim() === "#2563EB") throw new Error("couleur non appliquée : " + c);
});
await t("logo inaccessible à un autre établissement", async () => {
  const src = await p.getAttribute("aside img[src^='/logo/']", "src");
  const other = await b.newContext(); const q = await other.newPage();
  await login(q, "proviseur@demo.ecoleconnect.test");
  const r = await q.request.get(B + src); if (r.status() !== 404) throw new Error("statut " + r.status());
  const anon = await (await b.newContext()).request.get(B + src, { maxRedirects: 0 }); if (anon.status() === 200) throw new Error("accessible sans connexion");
});
await t("retour aux couleurs ÉcoleConnect", async () => {
  await p.goto(B + "/admin/parametres"); await p.click("button:has-text('Couleurs ÉcoleConnect')");
  await p.click("button:has-text(\"Enregistrer l'identité visuelle\")"); await p.waitForSelector("text=Identité visuelle enregistrée");
});
console.log(`\nRésultat : ${ok} réussis, ${ko} échoués`); console.log("Erreurs navigateur :", errs.length ? errs : "aucune");
await b.close();
