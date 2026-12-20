// Filme le vrai site image par image avec un temps virtuel, à 30 images par seconde exactes,
// les animations CSS et JavaScript avancent de 33,3 ms entre deux captures.
import { chromium } from "playwright";
import fs from "fs";

const BASE = "http://localhost:3300";
const OUT = new URL("./site", import.meta.url).pathname;
const IPS = 30, PAS = 1000 / IPS;
const b = await chromium.launch();

async function pagePrete(url, vp, dpr = 1, mobile = false) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  const p = await ctx.newPage();
  await p.clock.install();
  await p.goto(BASE + url, { waitUntil: "load" });
  await p.waitForTimeout(1500); // le temps réel laisse React s'hydrater et les polices arriver
  await avancer(p, 1200);
  return p;
}

async function avancer(p, ms) {
  await p.clock.runFor(ms);
  await p.evaluate((ms) => {
    for (const a of document.getAnimations()) {
      try {
        if (!a.__fige) { a.pause(); a.__fige = true; }
        a.currentTime = (a.currentTime ?? 0) + ms;
      } catch {}
    }
  }, ms);
}

async function defiler(p, y) {
  await p.evaluate((y) => window.scrollTo({ top: y, behavior: "instant" }), y);
}

const lisse = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

async function tourner(p, nom, nb, chaqueImage) {
  const dir = `${OUT}/${nom}`;
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < nb; i++) {
    if (chaqueImage) await chaqueImage(i);
    await avancer(p, PAS);
    await p.screenshot({ path: `${dir}/${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 92 });
  }
  console.log(nom, nb);
}

async function cliquer(p, selecteur, texte) {
  await p.evaluate(([sel, txt]) => {
    const els = [...document.querySelectorAll(sel)];
    const el = txt ? els.find((e) => e.textContent.includes(txt)) : els[0];
    if (el && !el.disabled) el.click();
  }, [selecteur, texte]);
}

async function haut(p, sel) {
  return p.evaluate((sel) => {
    const el = document.querySelector(sel);
    return el ? el.getBoundingClientRect().top + window.scrollY : 0;
  }, sel);
}

const DESK = { width: 1440, height: 900 };

// 1. L'accueil, avec le héros puis la section du billet
{
  const p = await pagePrete("/", DESK);
  await tourner(p, "accueil_defile", 150, async (i) => {
    const t = i / IPS;
    await defiler(p, 760 * lisse((t - 0.8) / 3.6));
  });
  await p.context().close();
}

// 2. Le héros animé du billet quantique sur ordinateur
{
  const p = await pagePrete("/billet-quantique", DESK);
  await tourner(p, "billet_heros", 150);
  // 3. le manifeste et le parcours, en défilant
  const y0 = 760, y1 = 3900;
  await tourner(p, "billet_parcours", 210, async (i) => {
    await defiler(p, y0 + (y1 - y0) * lisse(i / 209));
  });
  // 4. La démonstration, émettre, copier puis vérifier
  const yDemo = await haut(p, "#demo");
  await defiler(p, yDemo - 40);
  await avancer(p, 800);
  await tourner(p, "billet_demo", 330, async (i) => {
    if (i === 20) await cliquer(p, "#demo button", "Émettre un billet");
    if (i === 95) await cliquer(p, '#demo button[aria-label="Étape suivante"]');
    if (i === 125) await cliquer(p, "#demo button", "Deviner au hasard");
    if (i === 160) await cliquer(p, "#demo button", "Copier le billet");
    if (i === 225) await cliquer(p, '#demo button[aria-label="Étape suivante"]');
    if (i === 250) await cliquer(p, "#demo button", "Vérifier");
  });
  // 5. le verdict, photon par photon
  const yVerdict = await haut(p, '[aria-labelledby="titre-verdict"]');
  await tourner(p, "billet_verdict", 150, async (i) => {
    await defiler(p, yVerdict - 120 + 60 * lisse(i / 149));
  });
  await p.context().close();
}

// 6. Billet quantique sur téléphone
{
  const p = await pagePrete("/billet-quantique", { width: 390, height: 844 }, 2, true);
  await tourner(p, "billet_mobile", 120);
  await p.context().close();
}

// 7. Les aperçus de l'accueil, en haute définition
{
  const ctx = await b.newContext({ viewport: DESK, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.waitForTimeout(1500);
  const apercus = p.locator('[class*="apercu"]');
  const n = await apercus.count();
  for (let i = 0; i < n; i++) {
    const el = apercus.nth(i);
    const cls = await el.getAttribute("class");
    if (/apercuLigne/.test(cls)) continue;
    await el.scrollIntoViewIfNeeded();
    await p.waitForTimeout(300);
    await el.screenshot({ path: `${OUT}/apercu_${i}.png` });
  }
  await p.locator('[class*="sommaire"]').first().screenshot({ path: `${OUT}/sommaire.png` });
  console.log("aperçus", n);
  await ctx.close();
}

// 8. La page de connexion
{
  const ctx = await b.newContext({ viewport: DESK, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  await p.goto(BASE + "/connexion", { waitUntil: "networkidle" });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/connexion.jpg`, type: "jpeg", quality: 92 });
  await ctx.close();
}

await b.close();
