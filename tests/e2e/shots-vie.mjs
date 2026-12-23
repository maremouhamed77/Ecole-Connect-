import { espace, ident } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = "http://localhost:3000", out = "/home/user/e2e/vie-propres"; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
async function ctx(id, mobile = false) {
  const c = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await c.newPage();
  await p.goto(B + espace(id)); await p.fill("#f-identifier", ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForLoadState("networkidle"); return p;
}
const shot = async (p, url, n) => { await p.goto(B + url); await p.waitForLoadState("networkidle"); await p.addStyleTag({ content: "nextjs-portal{display:none!important}" }); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/${n}.jpg`, quality: 85, fullPage: true }); };
const D = "demo.ecoleconnect.test";
const par = await ctx(`parent.diop@${D}`);
await shot(par, "/parent", "01-parent-accueil");
await shot(par, "/parent/notes", "02-parent-notes");
await shot(par, "/parent/notes?vue=moyennes", "03-parent-moyennes");
await shot(par, "/parent/emploi-du-temps", "04-parent-emploi-du-temps");
await shot(par, "/parent/vie-scolaire", "05-parent-absences");
const prof = await ctx(`prof.maths@${D}`);
await prof.goto(B + "/enseignant/notes"); const href = await prof.getAttribute("a[href^='/enseignant/notes/']", "href");
await shot(prof, href, "06-enseignant-saisie-notes");
await shot(prof, "/enseignant/appel", "07-enseignant-appel");
const adm = await ctx(`proviseur@${D}`);
await shot(adm, "/admin/emplois-du-temps", "08-direction-emplois-du-temps");
const el = await ctx(`eleve.awa@${D}`, true);
await shot(el, "/eleve", "09-eleve-accueil-mobile");
await b.close(); console.log("ok");
