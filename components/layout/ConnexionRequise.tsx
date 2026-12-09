"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { creerClient } from "@/lib/supabase/client";

// Affiche l'espace client seulement avec une session ouverte.
// Sans session, envoie vers la connexion avec l'adresse actuelle dans "suite",
// pour revenir ici ensuite, par exemple sur le lien d'une demande d'argent.
// La vraie protection reste le RLS, ce composant évite seulement d'afficher des pages vides.
export function ConnexionRequise({ children }: { children: ReactNode }) {
  const [connecte, setConnecte] = useState(false);
  const router = useRouter();
  const chemin = usePathname();

  useEffect(() => {
    creerClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        if (session) return setConnecte(true);
        const suite = window.location.pathname + window.location.search;
        router.replace(`/connexion?suite=${encodeURIComponent(suite)}`);
      });
  }, [router, chemin]);
  return (
    <div
      hidden={!connecte}
      style={connecte ? { display: "contents" } : undefined}
    >
      {children}
    </div>
  );
}
