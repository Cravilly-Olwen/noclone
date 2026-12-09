import type { NextRequest } from "next/server";
import { tirerOctets } from "@/lib/qrng";

// On limite chaque demande pour qu'un visiteur ne vide pas la réserve en quelques appels
const TAILLE_MAX = 64;

// GET /api/qrng?nombre=16 renvoie des octets aléatoires et leur source
export async function GET(requete: NextRequest) {
  const nombre = Number(requete.nextUrl.searchParams.get("nombre") ?? 16);

  if (!Number.isInteger(nombre) || nombre < 1 || nombre > TAILLE_MAX) {
    return Response.json(
      {
        erreur: `Le nombre d'octets doit être compris entre 1 et ${TAILLE_MAX}.`,
      },
      { status: 400 },
    );
  }

  const tirage = await tirerOctets(nombre);

  // Des nombres aléatoires ne doivent jamais être mis en cache
  return Response.json(tirage, { headers: { "Cache-Control": "no-store" } });
}
