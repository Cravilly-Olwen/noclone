// On tire ici des octets aléatoires quantiques auprès de l'API de l'ANU
// La clé ANU_QRNG_API_KEY reste côté serveur, sans préfixe NEXT_PUBLIC_
// Sans clé ou si l'ANU ne répond pas, on passe au générateur de secours, comme prévu au plan

const ADRESSE_API = "https://api.quantumnumbers.anu.edu.au";

// L'API donne au plus 1024 valeurs par requête
const TAILLE_LOT = 1024;

const DELAI_MAX_MS = 5000;

export type SourceHasard = "anu" | "secours";

export type Tirage = {
  octets: number[];
  source: SourceHasard;
};

// L'offre gratuite compte les requêtes et non les valeurs, on garde donc un lot en réserve
let reserve: number[] = [];

async function demanderLot(cle: string): Promise<number[]> {
  const reponse = await fetch(
    `${ADRESSE_API}?length=${TAILLE_LOT}&type=uint8`,
    {
      headers: { "x-api-key": cle },
      cache: "no-store",
      signal: AbortSignal.timeout(DELAI_MAX_MS),
    },
  );

  // 403 pour une clé refusée et 429 pour un quota épuisé
  if (!reponse.ok) {
    throw new Error(`L'ANU a répondu ${reponse.status}.`);
  }

  const corps = (await reponse.json()) as { success?: unknown; data?: unknown };
  const valeurs = corps.data;

  if (
    corps.success !== true ||
    !Array.isArray(valeurs) ||
    !valeurs.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
  ) {
    throw new Error("Réponse inattendue de l'ANU.");
  }

  return valeurs;
}

// Chaque octet ne sort de la réserve qu'une seule fois
export async function tirerOctets(nombre: number): Promise<Tirage> {
  if (!Number.isInteger(nombre) || nombre < 1 || nombre > TAILLE_LOT) {
    throw new RangeError(
      `Le nombre d'octets doit être compris entre 1 et ${TAILLE_LOT}.`,
    );
  }

  const cle = process.env.ANU_QRNG_API_KEY;

  if (cle) {
    try {
      if (reserve.length < nombre) {
        reserve = reserve.concat(await demanderLot(cle));
      }
      return { octets: reserve.splice(0, nombre), source: "anu" };
    } catch (erreur) {
      console.warn(
        "API de l'ANU indisponible, générateur de secours utilisé.",
        erreur,
      );
    }
  }

  const octets = crypto.getRandomValues(new Uint8Array(nombre));
  return { octets: Array.from(octets), source: "secours" };
}
