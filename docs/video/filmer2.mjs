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

// Démonstration du billet, filmée au bon endroit de la page
{
  const p = await pagePrete("/billet-quantique", DESK);
  const yDemo = await haut(p, "#demo");
  // on descend progressivement pour que le titre se range comme sur le vrai site
  for (let k = 0; k <= 18; k++) { await defiler(p, yDemo + k * 100); await avancer(p, 60); }
  await avancer(p, 900);
  await tourner(p, "billet_demo", 330, async (i) => {
    if (i === 20) await cliquer(p, "#demo button", "Émettre un billet");
    if (i === 95) await cliquer(p, '#demo button[aria-label="Étape suivante"]');
    if (i === 125) await cliquer(p, "#demo button", "Deviner au hasard");
    if (i === 160) await cliquer(p, "#demo button", "Copier le billet");
    if (i === 225) await cliquer(p, '#demo button[aria-label="Étape suivante"]');
    if (i === 250) await cliquer(p, "#demo button", "Faire vérifier");
  });
  const yV = await haut(p, '[aria-labelledby="titre-verdict"]');
  await tourner(p, "billet_verdict", 150, async (i) => {
    await defiler(p, yV - 180 + 80 * lisse(i / 149));
  });
  const yC = await p.evaluate(() => {
    const h = [...document.querySelectorAll("h2")].find((e) => e.textContent.includes("chiffres"));
    return h ? h.getBoundingClientRect().top + scrollY : 0;
  });
  await tourner(p, "billet_chiffres", 150, async (i) => {
    await defiler(p, yC - 260 + 220 * lisse(i / 149));
  });
  await p.context().close();
}

await b.close();
