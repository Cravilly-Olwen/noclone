"use client";

// Bouton de confirmation d'une opération sensible par passkey.
//
// Pourquoi ce composant ?
// Avant une opération sensible (ouvrir le coffre, annuler un délai, signer une demande d'argent),
// le client doit prouver que c'est bien lui avec son empreinte, son visage ou son NIP.
// Ce bouton s'occupe de tout, la passkey, les messages et l'état du bouton.
// La page n'a plus qu'à réaliser l'opération avec l'identifiant de confirmation reçu.
//
// Sécurité
// La fonction SQL qui réalise l'opération doit appeler utiliser_confirmation().
// Sans cela, la confirmation ne protège rien, car le navigateur peut être contourné.
//
// Paramètres
//   operation        nom court en minuscules, le même que dans la fonction SQL
//   details          facultatif, détails signés avec l'opération (montant, motif)
//   onConfirmation   reçoit l'identifiant de confirmation. Une erreur lancée ici s'affiche sous le bouton
//   variant          primary, secondary ou danger, comme le Button de l'équipe
//   disabled         désactive le bouton
//
// Exemple
//   <ConfirmationPasskey
//     operation="ouvrir-coffre"
//     onConfirmation={async (confirmationId) => {
//       const { error } = await creerClient().rpc("ouvrir_coffre", {
//         id_confirmation: confirmationId,
//       });
//       if (error) throw new Error(error.message);
//     }}
//   >
//     Ouvrir le coffre
//   </ConfirmationPasskey>

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { confirmerAvecPasskey, messageErreur } from "@/lib/webauthn";

type Props = {
  operation: string;
  details?: Record<string, unknown>;
  onConfirmation: (confirmationId: string) => Promise<void> | void;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
};

export function ConfirmationPasskey({
  operation,
  details,
  onConfirmation,
  children,
  variant = "primary",
  disabled = false,
}: Props) {
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState(false);

  // Confirmation par passkey, puis opération de la page.
  // Le bouton reste désactivé pendant ce temps, pour éviter un double clic.
  async function confirmer() {
    setEnCours(true);
    setStatut("Confirmez sur votre appareil.");
    try {
      const confirmationId = await confirmerAvecPasskey(operation, details);
      setStatut("");
      await onConfirmation(confirmationId);
    } catch (erreur) {
      setStatut(messageErreur(erreur));
    } finally {
      setEnCours(false);
    }
  }

  // Le message sous le bouton est annoncé par les lecteurs d'écran.
  return (
    <div>
      <Button
        variant={variant}
        onClick={confirmer}
        disabled={disabled || enCours}
      >
        {children}
      </Button>
      <p role="status">{statut}</p>
    </div>
  );
}
