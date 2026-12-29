// Bouton œil des champs mot de passe : masqué au départ, visible au toucher, rien n'est envoyé ni perdu.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node mot-de-passe.mjs (aucune donnée nécessaire)
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-mot-de-passe";
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0;
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const must = (c, m) => { if (!c) throw new Error(m); };
for (const mobile of [false, true]) {
  const kind = mobile ? "telephone" : "ordinateur";
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 800 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(10000);
  const type = (id) => p.getAttribute(id, "type"), eye = (id) => p.locator(`button[aria-controls=${id.slice(1)}]`);
  const press = (id) => mobile ? eye(id).tap() : eye(id).click();
  await t(`connexion, ${kind} : voir puis masquer`, async () => {
    let posts = 0; p.on("request", (r) => { if (r.method() === "POST") posts++; });
    await p.goto(B + "/", { waitUntil: "networkidle" });
    await p.fill("#f-identifier", "ELV-0001-0457"); await p.fill("#f-password", "MonSecret2026");
    must(await type("#f-password") === "password", "doit être masqué au départ");
    await p.screenshot({ path: `${out}/${kind}-masque.png` });
    await press("#f-password");
    must(await type("#f-password") === "text", "doit être visible");
    must(await p.evaluate(() => document.activeElement?.id) === "f-password", "le champ a perdu le curseur");
    must(/^Masquer/.test(await eye("#f-password").getAttribute("aria-label")), "libellé");
    const i = await p.locator("#f-password").boundingBox(), e = await eye("#f-password").boundingBox();
    must(e.width >= 44 && e.height >= 40 && e.x + e.width <= i.x + i.width + 1, "bouton mal placé " + JSON.stringify([i, e]));
    must(await p.locator("#f-password").evaluate((el) => parseFloat(getComputedStyle(el).paddingRight)) >= 44, "le texte passe sous l'œil");
    await p.screenshot({ path: `${out}/${kind}-visible.png` });
    await press("#f-password");
    must(await type("#f-password") === "password" && await p.inputValue("#f-password") === "MonSecret2026", "valeur perdue");
    must(posts === 0, "l'œil a envoyé le formulaire");
  });
  await t(`connexion, ${kind} : le mot de passe affiché est bien envoyé`, async () => {
    await press("#f-password");
    const req = p.waitForRequest((r) => r.method() === "POST"); await p.click("button[type=submit]");
    must(((await req).postData() ?? "").includes("MonSecret2026"), "mot de passe absent de l'envoi");
  });
  await t(`création de compte, ${kind} : chaque champ a son œil`, async () => {
    await p.goto(B + "/compte", { waitUntil: "networkidle" });
    for (const id of ["#f-temp", "#f-password", "#f-confirm"]) must(await eye(id).count() === 1, id + " sans bouton");
    await press("#f-temp");
    must(await type("#f-temp") === "text" && await type("#f-password") === "password" && await type("#f-confirm") === "password", "les champs doivent être indépendants");
    await p.screenshot({ path: `${out}/${kind}-compte.png`, fullPage: true });
  });
  await c.close();
}
await b.close(); console.log(`${ok} réussis, ${ko} échoués`); process.exit(ko ? 1 : 0);
