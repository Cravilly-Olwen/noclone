"use client";

import { useReducer } from "react";
import {
  copier,
  emettre,
  NOMBRE_PHOTONS,
  OCTETS_PAR_BILLET,
  verifier,
  type BilletEmis,
  type Filtre,
  type Photon,
  type SourceHasard,
} from "@/lib/billet";

export type Demonstration = {
  etape: number;
  atteinte: number;
  billet: BilletEmis | null;
  filtres: Filtre[];
  copie: Photon[] | null;
  resultats: boolean[] | null;
  enCours: boolean;
  annonce: string;
};

type Action =
  | { type: "emission" }
  | { type: "emis"; billet: BilletEmis }
  | { type: "filtre"; rang: number; filtre: Filtre }
  | { type: "filtres"; filtres: Filtre[] }
  | { type: "copie" }
  | { type: "verdict" }
  | { type: "aller"; etape: number }
  | { type: "rejouer" };

const DEPART: Demonstration = {
  etape: 0,
  atteinte: 0,
  billet: null,
  filtres: Array.from({ length: NOMBRE_PHOTONS }, () => "droit"),
  copie: null,
  resultats: null,
  enCours: false,
  annonce: "",
};

export function nombreDeFaux(resultats: boolean[]) {
  return resultats.filter((juste) => !juste).length;
}

export function phraseVerdict(resultats: boolean[]) {
  const faux = nombreDeFaux(resultats);
  if (faux === 0) {
    return "Le faux est passé. Cela n’arrive qu’environ une fois sur cent.";
  }
  return faux === 1
    ? "Faux démasqué. 1 photon vous a trahi."
    : `Faux démasqué. ${faux} photons vous ont trahi.`;
}

function reduire(etat: Demonstration, action: Action): Demonstration {
  switch (action.type) {
    case "emission":
      return {
        ...etat,
        enCours: true,
        annonce: "Émission du billet en cours.",
      };
    case "emis":
      return {
        ...etat,
        billet: action.billet,
        enCours: false,
        annonce: `Billet émis, numéro ${action.billet.numero}. ${
          action.billet.source === "anu"
            ? "Hasard quantique de l’ANU."
            : "Générateur de secours."
        } Au faussaire de jouer.`,
        atteinte: Math.max(etat.atteinte, 1),
      };
    case "filtre": {
      const filtres = [...etat.filtres];
      filtres[action.rang] = action.filtre;
      return { ...etat, filtres };
    }
    case "filtres":
      return {
        ...etat,
        filtres: action.filtres,
        annonce: "Filtres choisis au hasard.",
      };
    case "copie":
      if (!etat.billet) return etat;
      return {
        ...etat,
        copie: copier(etat.billet, etat.filtres),
        annonce: "Copie fabriquée. À la banque de vérifier.",
        atteinte: 2,
      };
    case "verdict": {
      if (!etat.billet || !etat.copie) return etat;
      const resultats = verifier(etat.billet, etat.copie);
      return { ...etat, resultats, annonce: phraseVerdict(resultats) };
    }
    case "aller":
      return action.etape <= etat.atteinte
        ? { ...etat, etape: action.etape }
        : etat;
    case "rejouer":
      return { ...DEPART, annonce: "Démonstration remise à zéro." };
  }
}

// On demande les octets à la route de l'ANU, et on passe au générateur du navigateur si elle échoue
async function tirerOctets(): Promise<{
  octets: number[];
  source: SourceHasard;
}> {
  try {
    const reponse = await fetch(`/api/qrng?nombre=${OCTETS_PAR_BILLET}`, {
      cache: "no-store",
    });
    if (!reponse.ok) throw new Error(`Réponse ${reponse.status}`);
    const tirage = (await reponse.json()) as {
      octets?: unknown;
      source?: unknown;
    };
    const { octets, source } = tirage;
    if (
      Array.isArray(octets) &&
      octets.length === OCTETS_PAR_BILLET &&
      octets.every((n) => Number.isInteger(n) && n >= 0 && n <= 255) &&
      (source === "anu" || source === "secours")
    ) {
      return { octets, source };
    }
    throw new Error("Réponse inattendue");
  } catch {
    return {
      octets: Array.from(
        crypto.getRandomValues(new Uint8Array(OCTETS_PAR_BILLET)),
      ),
      source: "secours",
    };
  }
}

// On laisse le temps de voir le résultat d'une étape avant de faire glisser la suivante au centre
const PAUSE_MS = 1400;

export function useDemonstration() {
  const [demo, envoyer] = useReducer(reduire, DEPART);
  const avancer = (etape: number) =>
    window.setTimeout(() => envoyer({ type: "aller", etape }), PAUSE_MS);

  const actions = {
    async emettre() {
      envoyer({ type: "emission" });
      const { octets, source } = await tirerOctets();
      envoyer({ type: "emis", billet: emettre(octets, source) });
      avancer(1);
    },
    choisir(rang: number, filtre: Filtre) {
      envoyer({ type: "filtre", rang, filtre });
    },
    deviner() {
      const octets = crypto.getRandomValues(new Uint8Array(NOMBRE_PHOTONS));
      envoyer({
        type: "filtres",
        filtres: Array.from(octets, (octet) =>
          octet & 1 ? "penche" : "droit",
        ),
      });
    },
    copier() {
      envoyer({ type: "copie" });
      avancer(2);
    },
    verifier() {
      envoyer({ type: "verdict" });
    },
    aller(etape: number) {
      envoyer({ type: "aller", etape });
    },
    rejouer() {
      envoyer({ type: "rejouer" });
    },
  };

  return { demo, actions };
}

export type ActionsDemonstration = ReturnType<
  typeof useDemonstration
>["actions"];
