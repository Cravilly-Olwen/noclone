import type { Metadata } from "next";
import { Suspense } from "react";
import { Chargement, HistoriqueCompte } from "./HistoriqueCompte";

// Historique d'un compte, ouvert depuis l'accueil.
// L'identifiant du compte n'est connu qu'à la requête, on le lit donc sous Suspense.

export const metadata: Metadata = { title: "Historique du compte" };

export default function PageCompte({ params }: PageProps<"/comptes/[id]">) {
  return (
    <Suspense fallback={<Chargement />}>
      <HistoriqueCompte params={params} />
    </Suspense>
  );
}
