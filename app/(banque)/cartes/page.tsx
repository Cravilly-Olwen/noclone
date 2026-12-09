"use client";

// Page des cartes bancaires.
//
// Pourquoi bloquer sans passkey, mais débloquer avec ?
// Une carte perdue ou volée doit pouvoir être bloquée tout de suite, en un clic.
// La débloquer demande une passkey : un voleur qui a pris le téléphone déverrouillé
// ne peut pas réactiver la carte.
//
// Fonctions SQL utilisées
//   bloquer_carte     immédiate
//   debloquer_carte   après une confirmation par passkey (opération « debloquer-carte »)
//
// « use client », car la page utilise le navigateur et des états React.

import { useEffect, useState } from "react";
import { CarteBancaire } from "@/components/banque/CarteBancaire";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Button } from "@/components/ui/Button";
import { creerClient } from "@/lib/supabase/client";

type Carte = {
  id: string;
  derniers_chiffres: string;
  couleur: "cobalt" | "emerald" | "cherry" | "lavender";
  bloquee: boolean;
  date_expiration: string;
  comptes: { nom: string };
};

// Cartes du client connecté, avec le nom de leur compte. Le RLS ne renvoie que les siennes.
async function lireCartes(): Promise<Carte[]> {
  const { data } = await creerClient()
    .from("cartes")
    .select(
      "id, derniers_chiffres, couleur, bloquee, date_expiration, comptes(nom)",
    )
    .order("date_expiration")
    .throwOnError();
  return data as unknown as Carte[];
}

export default function PageCartes() {
  // undefined pendant le chargement.
  const [cartes, setCartes] = useState<Carte[]>();
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");

  function recharger() {
    lireCartes()
      .then(setCartes)
      .catch((e: Error) => setErreur(e.message));
  }

  useEffect(recharger, []);

  async function bloquer(id: string) {
    setErreur("");
    const { error } = await creerClient().rpc("bloquer_carte", {
      id_carte: id,
    });
    if (error) return setErreur(error.message);
    setMessage("Carte bloquée. Plus aucun paiement ne passera avec elle.");
    recharger();
  }

  // Appelée par ConfirmationPasskey une fois la passkey vérifiée.
  // Une erreur lancée ici s'affiche sous le bouton.
  async function debloquer(id: string, confirmationId: string) {
    const { error } = await creerClient().rpc("debloquer_carte", {
      id_carte: id,
      id_confirmation: confirmationId,
    });
    if (error) throw new Error(error.message);
    setMessage("Carte débloquée.");
    recharger();
  }

  if (cartes === undefined && !erreur) return null;

  return (
    <main>
      <h1>Mes cartes</h1>
      <p>
        Carte perdue ou volée ? Bloquez-la en un clic. Pour la débloquer, votre
        passkey vous sera demandée.
      </p>

      {erreur && <p role="alert">{erreur}</p>}
      <p role="status">{message}</p>

      {cartes?.length === 0 && <p>Vous n&apos;avez pas encore de carte.</p>}

      {cartes?.map((carte) => (
        <section key={carte.id}>
          <CarteBancaire
            nom={carte.comptes.nom}
            derniersChiffres={carte.derniers_chiffres}
            couleur={carte.couleur}
            dateExpiration={carte.date_expiration}
            bloquee={carte.bloquee}
          />
          {carte.bloquee ? (
            <ConfirmationPasskey
              operation="debloquer-carte"
              variant="secondary"
              onConfirmation={(confirmationId) =>
                debloquer(carte.id, confirmationId)
              }
            >
              Débloquer la carte
            </ConfirmationPasskey>
          ) : (
            <Button variant="danger" onClick={() => bloquer(carte.id)}>
              Bloquer la carte
            </Button>
          )}
        </section>
      ))}
    </main>
  );
}
