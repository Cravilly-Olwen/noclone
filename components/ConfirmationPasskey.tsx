"use client";

// Bouton de confirmation d'une opération sensible par passkey (T15).
// À placer dans une page avant une opération sensible, par exemple ouvrir le coffre.
// Au clic, l'appareil demande l'empreinte, le visage ou le NIP. Une fois la passkey vérifiée,
// onConfirmation reçoit l'identifiant de la confirmation, à transmettre à la fonction SQL
// qui réalise l'opération. Cette fonction SQL appelle utiliser_confirmation() avant d'agir.
// Si onConfirmation lance une erreur, son message s'affiche sous le bouton.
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
  // Nom court en minuscules, le même que dans la fonction SQL, par exemple ouvrir-coffre.
  operation: string;
  // Détails facultatifs signés avec l'opération, par exemple le montant d'une demande d'argent.
  details?: Record<string, unknown>;
  // Appelée avec l'identifiant de la confirmation, une fois la passkey vérifiée.
  onConfirmation: (confirmationId: string) => Promise<void> | void;
  // Texte du bouton.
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

  async function confirmer() {
    setEnCours(true);
    setStatut("Confirmez avec votre empreinte, votre visage ou votre NIP.");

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

  return (
    <div>
      <Button
        variant={variant}
        onClick={confirmer}
        disabled={disabled || enCours}
      >
        {children}
      </Button>
      {/* Zone de messages, annoncée par les lecteurs d'écran */}
      <p role="status">{statut}</p>
    </div>
  );
}
