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
  const cw = telephone ? Math.min(w * 0.46, 210) : (F - 2 * g) / 3;
  const ch = telephone ? cw * 1.41 : Math.max(Hs, cw * 1.25);
  const eventail = telephone ? w * 0.27 : cw * 0.98;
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
    const x = melanger(x0, (i - 1) * eventail, pivot) * (1 + 0.04 * bascule);
    const rz = [-12, 0, 8][i] * bascule;
    const y = [26, 0, 12][i] * bascule * (telephone ? 0.6 : 1);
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
