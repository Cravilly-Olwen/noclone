"use client";

// Page « Est-ce vraiment nous ? » (T34, bonus).
//
// Pourquoi cette page ?
// Pendant un appel qui prétend venir de Noclone, le client vérifie ici si un conseiller
// l'appelle vraiment. Toute la vérification est dans le composant EstCeVraimentNous,
// que l'équipe peut aussi afficher ailleurs, par exemple sur l'accueil.
//
// La page vérifie seulement la session, car le composant a besoin d'un client connecté.
//
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { EstCeVraimentNous } from "@/components/securite/EstCeVraimentNous";
import { creerClient } from "@/lib/supabase/client";

export default function PageEstCeVraimentNous() {
  // null tant que la page n'a pas vérifié la session.
  const [connecte, setConnecte] = useState<boolean | null>(null);

  useEffect(() => {
    creerClient()
      .auth.getSession()
      .then(({ data }) => setConnecte(data.session !== null));
  }, []);

  if (connecte === null) return null;

  return (
    <main>
      <h1>Est-ce vraiment nous ?</h1>
      {connecte ? (
        <EstCeVraimentNous />
      ) : (
        <p>
          Connectez-vous pour vérifier si Noclone vous appelle vraiment.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      )}
    </main>
  );
}
