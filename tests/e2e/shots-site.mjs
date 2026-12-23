import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
const B = "http://127.0.0.1:3000", D = "demo.ecoleconnect.test", out = "../../web/public/site";
const b = await chromium.launch({ args: ["--no-sandbox"] });
async function as(id, mobile) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
  const p = await c.newPage();
  await p.goto(B + espace(id)); await p.fill("#f-identifier", ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); return p;
}
const snap = (p, f) => p.screenshot({ path: `${out}/${f}`, type: "jpeg", quality: 72 });
let p = await as(`proviseur@${D}`);
await snap(p, "admin.jpg");
await p.goto(B + "/admin/eleves"); await snap(p, "eleves.jpg");
await p.goto(B + "/admin/enseignants"); await snap(p, "enseignants.jpg");
await p.goto(B + "/admin/classes"); await p.click("text=Tle S2"); await p.waitForLoadState("networkidle"); await snap(p, "classe.jpg");
p = await as("prof.maths"); await snap(p, "enseignant.jpg");
p = await as("parent.diop", true); await snap(p, "parent.jpg");
p = await as("awa.diop", true); await snap(p, "eleve.jpg");
await b.close();
