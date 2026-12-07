// Passkeys côté navigateur, utilisées par toutes les pages de Noclone.
//
// Pourquoi ce fichier ?
// Les pages ne parlent jamais directement à l'appareil ni à la fonction Edge.
// Elles appellent ces fonctions, qui cachent le protocole WebAuthn et les échanges avec le serveur.
//
// Chaque opération se fait en trois temps
//   1. La fonction Edge « passkeys » crée un défi aléatoire.
//   2. L'appareil demande l'empreinte, le visage ou le NIP, puis crée une passkey ou signe le défi.
//      La bibliothèque SimpleWebAuthn appelle navigator.credentials et convertit les formats.
//   3. La fonction Edge vérifie la réponse. La clé privée ne quitte jamais l'appareil.
//
// Fonctions disponibles
//   inscrireAvecPasskey    crée le compte et sa première passkey, puis ouvre la session
//   connecterAvecPasskey   signe un défi avec une passkey existante, puis ouvre la session
//   confirmerAvecPasskey   confirme une opération sensible et renvoie l'identifiant de confirmation
//   ajouterPasskey         ajoute une passkey sur un autre appareil, après une confirmation
//   recupererCompte        crée une nouvelle passkey avec le code de récupération, puis ouvre la session
//   messageErreur          traduit une erreur en message court pour l'utilisateur

import {
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { creerClient } from "@/lib/supabase/client";

// ---------------------------------------------------------------------------
// Opérations utilisées par les pages
// ---------------------------------------------------------------------------

export async function inscrireAvecPasskey(client: {
  prenom: string;
  nom: string;
  courriel: string;
}) {
  const { tokenHash } = await creerPasskey<{ tokenHash: string }>(
    "inscription",
    client,
  );
  await ouvrirSession(tokenHash);
}

export async function connecterAvecPasskey() {
  const { tokenHash } = await signerDefi<{ tokenHash: string }>("connexion");
  await ouvrirSession(tokenHash);
}

// operation est un nom court, par exemple « ouvrir-coffre ». details est facultatif,
// par exemple le montant d'une demande d'argent, et la passkey le signe aussi.
// L'identifiant renvoyé doit être transmis à la fonction SQL qui réalise l'opération.
export async function confirmerAvecPasskey(
  operation: string,
  details: Record<string, unknown> = {},
): Promise<string> {
  const { confirmationId } = await signerDefi<{ confirmationId: string }>(
    "confirmation",
    { operation, details },
  );
  return confirmationId;
}

export async function ajouterPasskey(confirmationId: string) {
  await creerPasskey("ajout", { confirmationId });
}

export async function recupererCompte(courriel: string, code: string) {
  const { tokenHash } = await creerPasskey<{ tokenHash: string }>(
    "recuperation",
    { courriel, code },
  );
  await ouvrirSession(tokenHash);
}

export function messageErreur(erreur: unknown): string {
  if (!(erreur instanceof Error)) return "Une erreur est survenue. Réessayez.";
  if (erreur.name === "NotAllowedError") return "Opération annulée. Réessayez.";
  if (erreur.name === "InvalidStateError") {
    return "Cet appareil est déjà enregistré. Choisissez-en un autre.";
  }
  return erreur.message;
}

// ---------------------------------------------------------------------------
// Outils internes
// ---------------------------------------------------------------------------

// Crée une nouvelle passkey sur l'appareil (inscription, ajout, récupération).
async function creerPasskey<Resultat>(
  etape: string,
  donnees: object,
): Promise<Resultat> {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>(`${etape}-options`, donnees);
  const reponse = await startRegistration({ optionsJSON: options });
  return appelerFonction<Resultat>(`${etape}-verifier`, { defiId, reponse });
}

// Signe un défi avec une passkey déjà enregistrée (connexion, confirmation).
async function signerDefi<Resultat>(
  etape: string,
  donnees: object = {},
): Promise<Resultat> {
  const { defiId, options } = await appelerFonction<{
    defiId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>(`${etape}-options`, donnees);
  const reponse = await startAuthentication({ optionsJSON: options });
  return appelerFonction<Resultat>(`${etape}-verifier`, { defiId, reponse });
}

// Appelle une action de la fonction Edge. En cas d'erreur, la fonction renvoie
// { erreur } avec un message déjà prêt pour l'utilisateur.
async function appelerFonction<Reponse>(
  action: string,
  donnees: object = {},
): Promise<Reponse> {
  const { data, error } = await creerClient().functions.invoke("passkeys", {
    body: { action, ...donnees },
  });
  if (error) {
    const corps = await error.context?.json?.().catch(() => null);
    throw new Error(
      corps?.erreur ?? "Service indisponible. Réessayez dans un instant.",
    );
  }
  return data;
}

// Échange le jeton renvoyé par la fonction Edge contre une session Supabase.
async function ouvrirSession(tokenHash: string) {
  const { error } = await creerClient().auth.verifyOtp({
    token_hash: tokenHash,
    type: "magiclink",
  });
  if (error) throw new Error("Connexion impossible. Réessayez.");
}
