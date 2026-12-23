// Accueil de l'administration : les 5 dernières fonctionnalités utilisées, de la plus récente à la moins récente.
// Usage : BASE=http://localhost:3000 OUT=/tmp/captures node --env-file=web/.env.local tests/e2e/accueil-admin.mjs
// (base locale, données de démonstration : reset_demo_school())
import { ident, unfoldMenu } from "./espace.mjs";
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
const B = process.env.BASE ?? "http://localhost:3000", out = process.env.OUT ?? "/tmp/e2e-accueil-admin";
if (!/127\.0\.0\.1|localhost/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) { console.error("Base locale uniquement."); process.exit(2); }
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ args: ["--no-sandbox"] });
let ok = 0, ko = 0; const errs = [];
const t = async (n, fn) => { try { await fn(); ok++; console.log("  ✓", n); } catch (e) { ko++; console.log("  ✗", n, e.message.split("\n").slice(0, 4).join(" | ")); } };
const same = (a, e) => { if (a.join() !== e.join()) throw new Error(`obtenu ${a.join(" ")} | attendu ${e.join(" ")}`); };
const signIn = async (p, id) => {
  await p.goto(B); await p.fill("#f-identifier", await ident(id)); await p.fill("#f-password", "Demo2026!");
  await p.click("button[type=submit]"); await p.waitForURL((u) => u.pathname !== "/"); await p.getByRole("navigation", { name: "Raccourcis" }).waitFor();
  if (await p.locator("aside").isVisible()) await unfoldMenu(p);
};
const open = async (mobile) => {
  const c = await b.newContext({ deviceScaleFactor: 2, ...(mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1360, height: 860 } }) });
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => errs.push(e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource|caret-color/.test(m.text())) errs.push(m.text()); });
  return p;
};
const bar = (p) => p.getByRole("navigation", { name: "Raccourcis" });
const list = (p) => bar(p).locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href").replace("/admin/", "")));
const go = async (p, h) => { await p.locator(`aside a[href="/admin/${h}"]`).click(); await p.waitForURL(`**/admin/${h}`); };
const home = async (p) => { await p.locator('aside a[href="/admin"]').click(); await p.waitForURL("**/admin"); await bar(p).waitFor(); };
// Attend que la page ouverte soit mémorisée avant un rechargement complet
const kept = (p, h) => p.waitForFunction((x) => decodeURIComponent(document.cookie).includes("=/admin/" + x), h);

const p = await open(); await signIn(p, "proviseur");
await t("première visite : 5 boutons courants, sans « Plus » ni « Ajouter un élève »", async () => {
  same(await list(p), ["eleves", "absences", "notes", "communication", "suivi"]);
  if (await bar(p).getByRole("button").count()) throw new Error("bouton Plus encore là");
  if (await p.locator('main a[href="/admin/eleves/nouveau"]').count()) throw new Error("Ajouter un élève encore là");
});
await t("les pages ouvertes passent en tête, la plus récente d'abord", async () => {
  for (const h of ["finances", "classes", "documents"]) await go(p, h);
  await home(p); same(await list(p), ["documents", "classes", "finances", "eleves", "absences"]);
});
await t("une page déjà présente remonte sans doublon, la plus ancienne sort", async () => {
  for (const h of ["bulletins", "messages", "finances", "parametres"]) await go(p, h);
  await home(p); same(await list(p), ["parametres", "finances", "messages", "bulletins", "documents"]);
});
await t("un raccourci cliqué remonte aussi, une sous-page compte pour sa rubrique", async () => {
  await bar(p).locator('a[href="/admin/bulletins"]').click(); await p.waitForURL("**/admin/bulletins"); await kept(p, "bulletins");
  await p.goto(B + "/admin/eleves/nouveau"); await kept(p, "eleves"); await home(p);
  same(await list(p), ["eleves", "bulletins", "parametres", "finances", "messages"]);
});
await t("l'ordre est gardé après rechargement et reconnexion", async () => {
  const e = ["eleves", "bulletins", "parametres", "finances", "messages"];
  await p.reload(); await bar(p).waitFor(); same(await list(p), e);
  await p.locator("aside").getByRole("button", { name: /déconn/i }).click(); await p.waitForURL((u) => u.pathname === "/");
  await signIn(p, "proviseur"); same(await list(p), e);
  await p.waitForTimeout(900); await p.screenshot({ path: `${out}/1-ordinateur.png` });
});
await t("un autre compte sur le même ordinateur a sa propre liste", async () => {
  await p.locator("aside").getByRole("button", { name: /déconn/i }).click(); await p.waitForURL((u) => u.pathname === "/");
  await signIn(p, "secretariat"); same(await list(p), ["eleves", "absences", "notes", "communication", "suivi"]);
});
await t("téléphone : 5 boutons aussi", async () => {
  const m = await open(true); await signIn(m, "proviseur"); await m.goto(B + "/admin/finances"); await kept(m, "finances"); await m.goto(B + "/admin");
  await bar(m).waitFor(); same(await list(m), ["finances", "eleves", "absences", "notes", "communication"]);
  await m.waitForTimeout(900); await m.screenshot({ path: `${out}/2-telephone.png` });
});
await t("les autres espaces gardent leur bouton « Plus »", async () => {
  const e = await open(); await signIn(e, "prof.maths"); await bar(e).getByRole("button", { name: "Plus" }).waitFor();
});
await t("aucune erreur dans la console", async () => { if (errs.length) throw new Error([...new Set(errs)].slice(0, 3).join(" | ")); });
console.log(`${ok} réussis, ${ko} échoués`); await b.close(); process.exit(ko ? 1 : 0);
