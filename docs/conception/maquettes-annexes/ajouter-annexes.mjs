// On ajoute les trois annexes à la fin du PDF des maquettes fil de fer
// On le lance depuis la racine du dépôt avec node docs/conception/maquettes-annexes/ajouter-annexes.mjs
// L'assemblage demande Python et pypdf, comme pour les sept planches d'origine
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const source = new URL("index.html", import.meta.url);
const maquettes = fileURLToPath(
  new URL("../8web101-maquettes-fil-de-fer-noclone.pdf", import.meta.url),
);
const dossier = mkdtempSync(join(tmpdir(), "annexes-"));
const annexes = join(dossier, "annexes.pdf");

// Sans lissage des polices Chromium garde les largeurs exactes des lettres
const navigateur = await chromium.launch({
  args: ["--font-render-hinting=none"],
});
const page = await navigateur.newPage();
await page.goto(source.href, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.pdf({
  path: annexes,
  preferCSSPageSize: true,
  printBackground: true,
});
await navigateur.close();

// On garde les sept planches d'origine et on remplace les annexes déjà présentes
const assemblage = `
import io, sys
from pypdf import PdfReader, PdfWriter
chemin, annexes = sys.argv[1], sys.argv[2]
with open(chemin, "rb") as fichier:
    original = PdfReader(io.BytesIO(fichier.read()))
sortie = PdfWriter()
for page in original.pages[:7]:
    sortie.add_page(page)
for page in PdfReader(annexes).pages:
    sortie.add_page(page)
if original.metadata:
    sortie.add_metadata(original.metadata)
with open(chemin, "wb") as fichier:
    sortie.write(fichier)
`;
const python = process.env.PYTHON ?? "python3";
const resultat = spawnSync(python, ["-c", assemblage, maquettes, annexes], {
  stdio: "inherit",
});
rmSync(dossier, { recursive: true, force: true });
if (resultat.status !== 0) {
  console.error(
    "L'assemblage a échoué. Installez pypdf avec pip install pypdf.",
  );
  process.exit(1);
}
console.log(`PDF mis à jour : ${maquettes}`);
