// On reprend ici les calculs d'animation du modèle Crimson Reach (licence MIT, voir licences/crimson-reach.txt)

export const borner = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

// On passe de 0 à 1 quand p va de a à b
export const segment = (p: number, a: number, b: number) =>
  borner((p - a) / (b - a));

export const sortieDouce = (t: number) => 1 - Math.pow(1 - t, 3);

export const douceur = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export const melanger = (a: number, b: number, t: number) => a + (b - a) * t;

// On éclaire le mot i sur n quand le manifeste est révélé à la fraction r
export const niveauMot = (i: number, n: number, r: number) =>
  borner(r * (n + 4) - i, 0, 1);

export function mouvementReduit() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let requeteTactile: MediaQueryList | null = null;

export function ecranTactile() {
  requeteTactile ??= window.matchMedia("(hover: none), (pointer: coarse)");
  return requeteTactile.matches;
}

let hauteurStable = 0;
let hauteurVisible = 0;
let largeurMesuree = 0;

// On mesure la grande hauteur d'écran, celle qui ne bouge pas avec la barre d'adresse
function mesurerGrandEcran() {
  const sonde = document.createElement("div");
  sonde.style.cssText =
    "position:fixed;top:0;left:0;width:0;height:100lvh;visibility:hidden;pointer-events:none";
  document.body.appendChild(sonde);
  const hauteur = sonde.offsetHeight;
  sonde.remove();
  return hauteur || window.innerHeight;
}

// Sur un écran tactile, on ne remesure que si la largeur change, par exemple quand l'écran pivote
export function hauteurEcran() {
  const largeur = window.innerWidth;
  if (!ecranTactile()) {
    hauteurStable = window.innerHeight;
    hauteurVisible = window.innerHeight;
  } else if (!hauteurStable || largeur !== largeurMesuree) {
    hauteurStable = mesurerGrandEcran();
    hauteurVisible = window.innerHeight;
  }
  largeurMesuree = largeur;
  const racine = document.documentElement;
  ecrire(racine, "--hauteur-ecran", `${hauteurStable}px`);
  // On garde aussi la hauteur visible au chargement, pour que le héros tienne sous la barre d'adresse
  ecrire(racine, "--hauteur-visible", `${hauteurVisible}px`);
  return hauteurStable;
}

const valeursEcrites = new WeakMap<HTMLElement, Map<string, string>>();

// On n'écrit un style que si sa valeur a vraiment changé depuis la dernière image
export function ecrire(
  element: HTMLElement | null | undefined,
  propriete: string,
  valeur: string,
) {
  if (!element) return;
  let valeurs = valeursEcrites.get(element);
  if (!valeurs) {
    valeurs = new Map();
    valeursEcrites.set(element, valeurs);
  }
  if (valeurs.get(propriete) === valeur) return;
  valeurs.set(propriete, valeur);
  element.style.setProperty(propriete, valeur);
}

// On arrondit les longueurs pour éviter des écritures qui ne changent rien à l'écran
export const px = (valeur: number) => `${Math.round(valeur * 10) / 10}px`;

// On relance le dessin à chaque défilement, une seule fois par image
export function suivreDefilement(dessiner: () => void) {
  let image = 0;
  const planifier = () => {
    if (!image) {
      image = requestAnimationFrame(() => {
        image = 0;
        dessiner();
      });
    }
  };
  dessiner();
  window.addEventListener("scroll", planifier, { passive: true });
  window.addEventListener("resize", planifier);
  return () => {
    window.removeEventListener("scroll", planifier);
    window.removeEventListener("resize", planifier);
    cancelAnimationFrame(image);
  };
}

// On découpe le billet en trois panneaux, qui pivotent en cartes puis s'écartent en éventail
// On décale le billet dans chaque panneau pour garder le dessin continu malgré les coupes
export function cadreParcours(p: number, w: number, h: number, reduit = false) {
  const telephone = w < 760;
  const F = telephone ? w * 0.92 : Math.min(1100, w * 0.78);
  const H0 = Math.min(F / 2.15, h * (telephone ? 0.36 : 0.6));
  const Hs = telephone ? H0 : Math.min(H0, 464, h * 0.53);
  const g = telephone ? 8 : 36;
  // Sur téléphone, on empile les cartes au lieu de les chevaucher, pour que chaque texte se lise
  const pile = 12;
  const cw = telephone ? w * 0.84 : (F - 2 * g) / 3;
  const ch = telephone
    ? Math.min(cw * 0.6, (h * 0.78 - 2 * pile) / 3)
    : Math.max(Hs, cw * 1.25);
  const eventail = cw * 0.98;
  const coupe = reduit ? 1 : douceur(segment(p, 0.26, 0.4));
  const bascule = reduit ? 1 : douceur(segment(p, 0.6, 0.76));
  const panneaux = [0, 1, 2].map((i) => {
    const pivot = reduit
      ? 1
      : douceur(segment(p, 0.43 + i * 0.03, 0.62 + i * 0.03));
    const ecart = g * coupe;
    const pw = (F - 2 * ecart) / 3;
    const largeur = melanger(pw, cw, pivot);
    const hauteur = melanger(melanger(H0, Hs, coupe), ch, pivot);
    const x0 = (i - 1) * (pw + ecart);
    const x = telephone
      ? melanger(x0, 0, pivot)
      : melanger(x0, (i - 1) * eventail, pivot) * (1 + 0.04 * bascule);
    const rz = (telephone ? [-3, 0, 2] : [-12, 0, 8])[i] * bascule;
    const y = telephone
      ? melanger(0, (i - 1) * (ch + pile), pivot)
      : [26, 0, 12][i] * bascule;
    return {
      x,
      y,
      largeur,
      hauteur,
      ry: 180 * pivot,
      rz,
      coupe,
      decalage: -(i * (F / 3) + (F / 3 - largeur) / 2),
    };
  });
  return {
    F,
    H0,
    panneaux,
    opaciteTitre: reduit ? 1 : melanger(0.3, 1, segment(p, 0.2, 0.4)),
  };
}

// On donne le décalage signé le plus court entre l'élément i et l'élément actif, sur une boucle de n
export function decalageBoucle(i: number, actif: number, n: number) {
  let d = (((i - actif) % n) + n) % n;
  if (d > n / 2) d -= n;
  return d;
}

// On fait rétrécir le grand titre vers le haut pendant que le carrousel monte dessous
export function cadreDemo(p: number, grand: number, reduit = false) {
  const t = reduit ? 1 : douceur(segment(p, 0.46, 0.84));
  const c = reduit ? 1 : sortieDouce(segment(p, 0.6, 0.94));
  return {
    echelle: melanger(grand, 1, t),
    montee: 1 - t,
    carrouselY: 1 - c,
    carrouselOpacite: c,
    sousTitreOpacite: reduit ? 1 : segment(p, 0.8, 0.94),
  };
}
