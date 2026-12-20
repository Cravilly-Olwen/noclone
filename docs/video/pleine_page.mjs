import { chromium } from "playwright";
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
for (const [url, nom] of [["/", "accueil"], ["/billet-quantique", "billet"], ["/connexion", "connexion"]]) {
  await p.goto("http://localhost:3300" + url, { waitUntil: "networkidle" });
  await p.waitForTimeout(2500);
  // on fait défiler pour déclencher les apparitions au défilement
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 400) { await p.evaluate(y => window.scrollTo(0, y), y); await p.waitForTimeout(120); }
  await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(800);
  await p.screenshot({ path: new URL(`./site/${nom}_pleine.jpg`, import.meta.url).pathname, fullPage: true, type: "jpeg", quality: 85 });
  console.log(nom, h);
}
await b.close();
