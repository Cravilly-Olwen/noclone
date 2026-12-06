"use client";

// Page de connexion par passkey.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { connecterAvecPasskey, messageErreur } from "@/lib/webauthn";
import { creerClient } from "@/lib/supabase/client";

// Prénom du client connecté, ou null sans session.
// La lecture de la fiche passe par le RLS, elle prouve donc que la session est bien ouverte.
async function lirePrenom(): Promise<string | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: client, error } = await supabase
    .from("clients")
    .select("prenom")
    .single();
  if (error) console.error(error);
  return client?.prenom ?? session.user.email ?? "";
}

export default function PageConnexion() {
  const [statut, setStatut] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [prenom, setPrenom] = useState<string | null>(null);

  // Au chargement, affiche la session si le client est déjà connecté.
  useEffect(() => {
    lirePrenom().then(setPrenom);
  }, []);

  async function connecter(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEnvoiEnCours(true);
    setStatut("Choisissez votre passkey Noclone sur votre appareil.");

    try {
      await connecterAvecPasskey();
      setStatut("Identité confirmée.");
      setPrenom(await lirePrenom());
    } catch (erreur) {
      setStatut(messageErreur(erreur));
    } finally {
      setEnvoiEnCours(false);
    }
  }

  async function deconnecter() {
    await creerClient().auth.signOut();
    setPrenom(null);
    setStatut("Vous êtes déconnecté.");
  }

  return (
    <main>
      <h1>Se connecter</h1>

      {prenom !== null && (
        <p>
          Connecté en tant que <strong>{prenom}</strong>.{" "}
          <button type="button" onClick={deconnecter}>
            Se déconnecter
          </button>
        </p>
      )}

      <form onSubmit={connecter}>
        <button type="submit" disabled={envoiEnCours}>
          Se connecter avec ma passkey
        </button>
        {/* Zone de messages, annoncée par les lecteurs d'écran */}
        <p role="status">{statut}</p>
      </form>

      <p>
        Pas encore client ? <Link href="/inscription">Ouvrir un compte</Link>
      </p>
      <p>
        Passkey perdue ? <Link href="/recuperation">Récupérer mon compte</Link>
      </p>
    </main>
  );
}
