// On régénère le PDF de la fiche avec le Chromium de Playwright
// On le lance depuis la racine du dépôt avec node docs/conception/fiche-analyse/generer-pdf.mjs
import { chromium } from "@playwright/test";
import { fileURLToPath } from "node:url";

const source = new URL("index.html", import.meta.url);
const sortie = fileURLToPath(
  new URL("../8web101-fiche-analyse-persona-noclone.pdf", import.meta.url),
);

// Sans lissage des polices Chromium garde les largeurs exactes des lettres
const navigateur = await chromium.launch({
  args: ["--font-render-hinting=none"],
});
const page = await navigateur.newPage();
await page.goto(source.href, { waitUntil: "load" });

// On attend les polices pour qu'elles soient intégrées au PDF
await page.evaluate(() => document.fonts.ready);

await page.pdf({
  path: sortie,
  preferCSSPageSize: true,
  printBackground: true,
});

await navigateur.close();
console.log(`PDF généré : ${sortie}`);
