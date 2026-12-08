import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
for (const rm of ["no-preference", "reduce"]) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: rm });
  const errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => m.type()==="error" && errs.push(m.text()));
  await p.goto("http://localhost:3000/"); await p.waitForTimeout(1200);
  await p.screenshot({ path: `/tmp/hero-${rm}.jpg`, quality: 70 });
  for (let y = 0; y < 8000; y += 600) { await p.mouse.wheel(0, 600); await p.waitForTimeout(150); }
  await p.waitForTimeout(800);
  const hidden = await p.$$eval("[style*='opacity']", els => els.filter(e => getComputedStyle(e).opacity === "0").length);
  await p.goto("http://localhost:3000/fonctionnalites"); await p.click("text=Notes et bulletins").catch(()=>{}); await p.waitForTimeout(600);
  console.log(rm, "éléments encore invisibles:", hidden, "erreurs:", errs.length ? errs : "aucune");
}
const ctx = await b.newContext({ javaScriptEnabled: false }); const q = await ctx.newPage();
await q.goto("http://localhost:3000/"); await q.screenshot({ path: "/tmp/nojs.jpg", quality: 60, fullPage: true });
console.log("sans JS: titre visible =", await q.locator("h1").isVisible());
await b.close();
