import { chromium } from "playwright";
const B = "http://localhost:3000", out = "/home/user/e2e/unipro";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function login(p, id) { await p.goto(B + "/connexion"); await p.fill("#f-identifier", id); await p.fill("#f-password", "Demo2026!"); await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); }
async function desk(id, pages) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  await login(p, id);
  for (const [path, name] of pages) { await p.goto(B + path); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}/${name}.jpg`, quality: 82 }); }
  await ctx.close();
}
async function phone(id, path, name) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true }); const p = await ctx.newPage();
  await login(p, id); await p.goto(B + path); await p.waitForLoadState("networkidle"); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${out}/${name}.jpg`, quality: 80, fullPage: true }); await ctx.close();
}
await desk("unipro.direction@demo.ecoleconnect.test", [["/admin", "01-direction-tableau-de-bord"], ["/admin/classes", "02-direction-classes"], ["/admin/eleves", "03-direction-etudiants"], ["/admin/parametres#identite", "04-identite-visuelle"]]);
await desk("unipro.enseignant@demo.ecoleconnect.test", [["/enseignant", "05-enseignant"]]);
await phone("unipro.etudiant@demo.ecoleconnect.test", "/eleve", "06-etudiant-telephone");
await phone("unipro.parent@demo.ecoleconnect.test", "/parent", "07-parent-telephone");
await b.close(); console.log("ok");
