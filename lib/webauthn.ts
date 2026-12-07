import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { creerClient } from "@/lib/supabase/client";

// Passkeys côté navigateur : inscription et connexion,
// puis confirmation des opérations sensibles et le Check.
//
// Chaque opération se fait en trois temps.
//   1. La fonction Edge « passkeys » crée un défi.
//   2. L'appareil demande l'empreinte, le visage ou le NIP, puis crée la passkey ou signe le défi.
//      La bibliothèque SimpleWebAuthn appelle navigator.credentials et convertit les formats.
//   3. La fonction Edge vérifie la réponse et renvoie un jeton, échangé contre une session Supabase.

// Inscription d'un nouveau client.
export async function inscrireAvecPasskey(client: {
  prenom: string;
  nom: string;
  courriel: string;
}) {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>("inscription-options", client);

  // L'appareil crée une paire de clés, garde la clé privée et renvoie la clé publique.
  const reponse = await startRegistration({ optionsJSON: options });

  const { tokenHash } = await appelerFonction<{ tokenHash: string }>(
    "inscription-verifier",
    { defiId, reponse },
  );
  await ouvrirSession(tokenHash);
}

// Connexion d'un client existant.
export async function connecterAvecPasskey() {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>("connexion-options");

  // L'appareil signe le défi avec la clé privée.
  const reponse = await startAuthentication({ optionsJSON: options });

  const { tokenHash } = await appelerFonction<{ tokenHash: string }>(
    "connexion-verifier",
    { defiId, reponse },
  );
  await ouvrirSession(tokenHash);
}

// Confirmation d'une opération sensible par le client connecté (T15).
// operation est un nom court en minuscules, par exemple « ouvrir-coffre » ou « annuler-delai ».
// details est facultatif, par exemple le montant et le motif d'une demande d'argent.
// La passkey signe aussi ces détails, qui ne peuvent donc plus être modifiés ensuite.
// Renvoie l'identifiant de la confirmation, à transmettre à la fonction SQL qui réalise l'opération.
// Cette fonction SQL appelle utiliser_confirmation(), sans quoi la confirmation ne protège rien.
export async function confirmerAvecPasskey(
  operation: string,
  details: Record<string, unknown> = {},
): Promise<string> {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>("confirmation-options", { operation, details });

  // L'appareil signe le défi avec la clé privée, après l'empreinte, le visage ou le NIP.
  const reponse = await startAuthentication({ optionsJSON: options });

  const { confirmationId } = await appelerFonction<{ confirmationId: string }>(
    "confirmation-verifier",
    { defiId, reponse },
  );
  return confirmationId;
}

// Ajout d'une passkey sur un autre appareil par le client connecté (T31).
// confirmationId vient d'une confirmation avec une passkey existante (opération ajouter-passkey).
export async function ajouterPasskey(confirmationId: string) {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>("ajout-options", { confirmationId });

  // Le navigateur propose l'appareil à utiliser, par exemple un téléphone ou une clé USB.
  const reponse = await startRegistration({ optionsJSON: options });

  await appelerFonction("ajout-verifier", { defiId, reponse });
}

// Récupération du compte quand le client a perdu toutes ses passkeys (T15).
// Avec son courriel et son code de récupération, il crée une nouvelle passkey sur cet appareil,
// puis la session s'ouvre.
export async function recupererCompte(courriel: string, code: string) {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>("recuperation-options", { courriel, code });

  const reponse = await startRegistration({ optionsJSON: options });

  const { tokenHash } = await appelerFonction<{ tokenHash: string }>(
    "recuperation-verifier",
    { defiId, reponse },
  );
  await ouvrirSession(tokenHash);
}

// Traduit une erreur en message compréhensible pour l'utilisateur.
export function messageErreur(erreur: unknown): string {
  if (!(erreur instanceof Error)) return "Une erreur inattendue est survenue.";
  if (erreur.name === "NotAllowedError") {
    return "Opération annulée ou délai dépassé. Réessayez quand vous êtes prêt.";
  }
  if (erreur.name === "InvalidStateError") {
    return "Cet appareil a déjà une passkey Noclone pour votre compte. Choisissez un autre appareil.";
  }
  return erreur.message;
}

// Appelle une action de la fonction Edge « passkeys » et renvoie sa réponse.
async function appelerFonction<Reponse>(
  action: string,
  donnees: object = {},
): Promise<Reponse> {
  const { data, error } = await creerClient().functions.invoke("passkeys", {
    body: { action, ...donnees },
  });
  if (error) {
    const corps = await error.context?.json?.().catch(() => null);
    throw new Error(corps?.erreur ?? "Le serveur est injoignable. Réessayez.");
  }
  return data;
}

// Échange le jeton renvoyé par la fonction Edge contre une vraie session Supabase.
async function ouvrirSession(tokenHash: string) {
  const { error } = await creerClient().auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  if (error) throw new Error("La session n’a pas pu s’ouvrir. Réessayez.");
}
