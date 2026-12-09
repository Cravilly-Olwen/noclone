// On simule ici le billet quantique imaginé par Stephen Wiesner, avec seize photons
// Les filtres, les orientations et les mesures au hasard viennent tous du même tirage

export type Filtre = "droit" | "penche";
export type Valeur = 0 | 1;
export type Photon = { filtre: Filtre; valeur: Valeur };
export type SourceHasard = "anu" | "secours";

export type BilletEmis = {
  numero: string;
  photons: Photon[];
  // Ce que lit un filtre mal choisi, tiré d'avance pour le faussaire et pour la banque
  hasardFaussaire: Valeur[];
  hasardBanque: Valeur[];
  source: SourceHasard;
};

export const NOMBRE_PHOTONS = 16;

// Un tirage complet demande un octet par photon et six octets pour le numéro
export const OCTETS_PAR_BILLET = NOMBRE_PHOTONS + 6;

// Le billet affiché avant toute émission, toujours le même pour que le serveur et le navigateur s'accordent
export const BILLET_DE_VITRINE: Photon[] = [
  "d0",
  "p1",
  "d1",
  "p0",
  "p0",
  "d0",
  "p1",
  "d1",
  "d1",
  "p0",
  "d0",
  "p1",
  "p1",
  "d0",
  "p0",
  "d1",
].map((code) => ({
  filtre: code[0] === "d" ? "droit" : "penche",
  valeur: code[1] === "1" ? 1 : 0,
}));

// Un filtre droit donne 0° ou 90°, un filtre penché 45° ou 135°
export function angle(photon: Photon): number {
  return (photon.filtre === "droit" ? 0 : 45) + photon.valeur * 90;
}

function bit(octet: number, rang: number): Valeur {
  return ((octet >> rang) & 1) as Valeur;
}

// Chaque octet décrit un photon bit par bit, les six derniers forment le numéro
export function emettre(octets: number[], source: SourceHasard): BilletEmis {
  const pourPhotons = octets.slice(0, NOMBRE_PHOTONS);
  const chiffres = octets
    .slice(NOMBRE_PHOTONS, OCTETS_PAR_BILLET)
    .map((octet) => octet.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  return {
    numero: `NC ${chiffres.slice(0, 4)} ${chiffres.slice(4, 8)} ${chiffres.slice(8, 12)}`,
    photons: pourPhotons.map((octet) => ({
      filtre: bit(octet, 0) ? "penche" : "droit",
      valeur: bit(octet, 1),
    })),
    hasardFaussaire: pourPhotons.map((octet) => bit(octet, 2)),
    hasardBanque: pourPhotons.map((octet) => bit(octet, 3)),
    source,
  };
}

// Le faussaire lit chaque photon avec le filtre qu'il devine, puis fabrique sa copie avec ce qu'il a lu
export function copier(billet: BilletEmis, filtres: Filtre[]): Photon[] {
  return billet.photons.map((photon, i) => ({
    filtre: filtres[i],
    valeur:
      filtres[i] === photon.filtre ? photon.valeur : billet.hasardFaussaire[i],
  }));
}

// La banque lit chaque photon de la copie avec le bon filtre et compare au registre
export function verifier(billet: BilletEmis, copie: Photon[]): boolean[] {
  return billet.photons.map((photon, i) => {
    const lu =
      copie[i].filtre === photon.filtre
        ? copie[i].valeur
        : billet.hasardBanque[i];
    return lu === photon.valeur;
  });
}

// Le faussaire se trompe de filtre une fois sur deux, et la banque le voit alors une fois sur deux
// Chaque photon trahit donc le faux une fois sur quatre, et un faux passe avec (3/4)^16
export const CHANCE_QU_UN_FAUX_PASSE = Math.pow(3 / 4, NOMBRE_PHOTONS);
