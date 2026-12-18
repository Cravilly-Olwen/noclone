// Produit la charte graphique en PDF et ajoute la note à la fin du prototype.
// Lancement depuis la racine du dépôt avec node docs/conception/charte-graphique/generer-pdf.mjs

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const dossier = path.dirname(fileURLToPath(import.meta.url));
const conception = path.resolve(dossier, "..");
const charte = path.join(conception, "8web101-charte-graphique-noclone.pdf");
const prototype = path.join(
  conception,
  "8web101-prototype-interactif-noclone.pdf",
);

// On ouvre une page source et on attend ses polices et ses images
async function ouvrir(navigateur, fichier) {
  const page = await navigateur.newPage();
  await page.goto(pathToFileURL(path.join(dossier, fichier)).href);
  await page.evaluate(() => document.fonts.ready);
  const cassees = await page.evaluate(() =>
    [...document.images]
      .filter((image) => !image.complete || image.naturalWidth === 0)
      .map((image) => image.getAttribute("src")),
  );
  if (cassees.length > 0) throw new Error(`Images introuvables ${cassees}`);
  return page;
}

// On cherche tout ce qui sort de sa page, de sa boîte ou de sa zone de défilement
async function debordements(page) {
  return page.evaluate(() => {
    const problemes = [];
    const nom = (el) =>
      `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]} « ${el.textContent.trim().slice(0, 40)} »`;
    document.querySelectorAll(".page").forEach((feuille, numero) => {
      const cadre = feuille.getBoundingClientRect();
      const pied = feuille.querySelector(".pied");
      const bas = pied ? pied.getBoundingClientRect().top : cadre.bottom;
      for (const el of [feuille, ...feuille.querySelectorAll("*")]) {
        const style = getComputedStyle(el);
        if (
          style.overflow !== "visible" &&
          (el.scrollWidth > el.clientWidth + 1 ||
            el.scrollHeight > el.clientHeight + 1)
        )
          problemes.push(`page ${numero + 1}, ${nom(el)} est coupé`);
        if (el === feuille || (pied && pied.contains(el))) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 && r.height === 0) continue;
        if (
          r.left < cadre.left - 0.5 ||
          r.right > cadre.right + 0.5 ||
          r.top < cadre.top - 0.5 ||
          r.bottom > bas + 0.5
        )
          problemes.push(`page ${numero + 1}, ${nom(el)} sort de la page`);
        const boite = el.parentElement.closest(".tuile, .carte, td, th");
        if (boite && feuille.contains(boite)) {
          const b = boite.getBoundingClientRect();
          if (r.right > b.right + 0.5 || r.bottom > b.bottom + 0.5)
            problemes.push(`page ${numero + 1}, ${nom(el)} sort de sa boîte`);
        }
      }
    });
    return problemes;
  });
}

async function imprimer(navigateur, fichier) {
  const page = await ouvrir(navigateur, fichier);
  const problemes = await debordements(page);
  if (problemes.length > 0) throw new Error(problemes.join("\n"));
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    tagged: false,
    outline: false,
  });
  await page.close();
  return pdf;
}

// On lit la table des objets d'un PDF sans flux d'objets
function lireObjets(texte) {
  const debut = Number(texte.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1]);
  const table = texte.slice(debut).match(/^xref\n0 (\d+)\n/);
  const positions = [];
  for (let i = 1; i < Number(table[1]); i++) {
    const ligne = texte.substr(debut + table[0].length + i * 20, 20);
    positions.push([i, Number(ligne.slice(0, 10))]);
  }
  positions.sort((a, b) => a[1] - b[1]);
  const objets = new Map();
  positions.forEach(([numero, position], i) => {
    const fin = i + 1 < positions.length ? positions[i + 1][1] : debut;
    objets.set(numero, texte.slice(position, fin));
  });
  return objets;
}

// La partie d'un objet avant son flux, la seule où l'on renumérote
function enTete(objet) {
  const flux = objet.search(/>>\s*stream\r?\n/);
  return flux === -1 ? objet : objet.slice(0, flux + 2);
}

function objetDe(texte, numero) {
  const trouve = texte.match(new RegExp(`\\n${numero} 0 obj\\n[\\s\\S]*?endobj\\n`));
  if (!trouve) throw new Error(`Objet ${numero} introuvable`);
  return trouve[0].slice(1);
}

// On ajoute la page de note par une mise à jour incrémentale du PDF
// Les octets des pages d'origine restent ainsi identiques
function ajouterNote(octetsPrototype, octetsNote) {
  const complet = octetsPrototype.toString("latin1");
  // On repart toujours du prototype d'origine, même après un premier ajout
  const base = complet.slice(0, complet.indexOf("%%EOF") + 5) + "\n";
  const trailer = base.slice(base.lastIndexOf("trailer"));
  const racine = Number(trailer.match(/\/Root (\d+) 0 R/)[1]);
  const infos = trailer.match(/\/Info (\d+) 0 R/)?.[1];
  const taille = Number(trailer.match(/\/Size (\d+)/)[1]);
  const precedent = Number(base.match(/startxref\s+(\d+)\s+%%EOF\s*$/)[1]);

  // On descend jusqu'au dernier nœud de l'arbre des pages
  const catalogue = objetDe(base, racine);
  let noeud = Number(catalogue.match(/\/Pages (\d+) 0 R/)[1]);
  const chemin = [];
  for (;;) {
    const texte = objetDe(base, noeud);
    chemin.push([noeud, texte]);
    const enfants = [...texte.match(/\/Kids \[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)];
    const dernier = Number(enfants.at(-1)[1]);
    if (!/\/Type \/Pages\b/.test(objetDe(base, dernier))) break;
    noeud = dernier;
  }
  const total = Number(chemin[0][1].match(/\/Count (\d+)/)[1]);
  if (total !== 18) throw new Error(`Le prototype a ${total} pages, et non 18`);

  // On prend la page de la note et tout ce qu'elle utilise, sauf son parent
  const note = lireObjets(octetsNote.toString("latin1"));
  const numeroPage = [...note].find(([, objet]) =>
    /\/Type \/Page\b/.test(enTete(objet)),
  )[0];
  const aParcourir = [numeroPage];
  const retenus = [];
  while (aParcourir.length > 0) {
    const numero = aParcourir.shift();
    if (retenus.includes(numero)) continue;
    retenus.push(numero);
    const tete = enTete(note.get(numero)).replace(/\/Parent \d+ 0 R/, "");
    if (/\/Type \/(Pages|Catalog)\b/.test(tete))
      throw new Error("La note renvoie à son arbre de pages");
    for (const [, ref] of tete.matchAll(/(\d+) 0 R/g)) aParcourir.push(Number(ref));
  }
  const nouveaux = new Map(retenus.map((ancien, i) => [ancien, taille + i]));
  const parent = chemin.at(-1)[0];

  const objets = [];
  for (const ancien of retenus) {
    const objet = note.get(ancien);
    const tete = enTete(objet);
    let nouvelleTete = tete
      .replace(/^\d+ 0 obj/, `${nouveaux.get(ancien)} 0 obj`)
      .replace(/(\d+) 0 R/g, (ref, numero) =>
        nouveaux.has(Number(numero)) ? `${nouveaux.get(Number(numero))} 0 R` : ref,
      );
    if (ancien === numeroPage)
      nouvelleTete = nouvelleTete.replace(/\/Parent \d+ 0 R/, `/Parent ${parent} 0 R`);
    objets.push([nouveaux.get(ancien), nouvelleTete + objet.slice(tete.length)]);
  }
  // Chaque nœud du chemin compte une page de plus, le dernier reçoit la note
  for (const [numero, texte] of chemin) {
    let nouveau = texte.replace(/\/Count (\d+)/, (_, n) => `/Count ${Number(n) + 1}`);
    if (numero === parent)
      nouveau = nouveau.replace(/\/Kids \[([^\]]*)\]/, (_, enfants) =>
        `/Kids [${enfants} ${nouveaux.get(numeroPage)} 0 R]`,
      );
    objets.push([numero, nouveau]);
  }

  let sortie = base;
  const positions = new Map();
  for (const [numero, texte] of objets) {
    positions.set(numero, sortie.length);
    sortie += texte.endsWith("\n") ? texte : `${texte}\n`;
  }
  const numeros = [...positions.keys()].sort((a, b) => a - b);
  let table = "xref\n";
  for (let i = 0; i < numeros.length; ) {
    let j = i;
    while (j + 1 < numeros.length && numeros[j + 1] === numeros[j] + 1) j++;
    table += `${numeros[i]} ${j - i + 1}\n`;
    for (let k = i; k <= j; k++)
      table += `${String(positions.get(numeros[k])).padStart(10, "0")} 00000 n \n`;
    i = j + 1;
  }
  const debutTable = sortie.length;
  const nouvelleTaille = Math.max(taille, ...numeros.map((n) => n + 1));
  sortie +=
    table +
    `trailer\n<</Size ${nouvelleTaille}\n/Root ${racine} 0 R\n` +
    (infos ? `/Info ${infos} 0 R\n` : "") +
    `/Prev ${precedent}>>\nstartxref\n${debutTable}\n%%EOF\n`;
  return Buffer.from(sortie, "latin1");
}

const navigateur = await chromium.launch();
try {
  fs.writeFileSync(charte, await imprimer(navigateur, "index.html"));
  console.log(`Charte écrite dans ${path.relative(process.cwd(), charte)}`);
  const note = await imprimer(navigateur, "note-prototype.html");
  fs.writeFileSync(prototype, ajouterNote(fs.readFileSync(prototype), note));
  console.log(`Note ajoutée à ${path.relative(process.cwd(), prototype)}`);
} finally {
  await navigateur.close();
}
