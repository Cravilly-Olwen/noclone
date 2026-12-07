"use client";

// Page de connexion par passkey.
//
// Pourquoi une passkey ?
// Il n'y a aucun mot de passe à voler ni à retenir. Le client confirme avec son empreinte,
// son visage ou son NIP, et la passkey ne fonctionne que sur le vrai site de Noclone,
// ce qui rend l'hameçonnage inutile.
//
// Déroulement
//   1. Le client clique sur « Se connecter ». Le navigateur propose ses passkeys Noclone,
//      sans courriel à saisir.
//   2. L'appareil signe un défi, la fonction Edge le vérifie et la session s'ouvre.
//   3. La page affiche le prénom du client, lu dans sa fiche grâce au RLS.
//
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { creerClient } from "@/lib/supabase/client";
import { connecterAvecPasskey, messageErreur } from "@/lib/webauthn";

// Prénom du client connecté, ou null sans session.
// La fiche n'est lisible que par son propriétaire (RLS), ce qui prouve que la session est ouverte.
async function lirePrenom(): Promise<string | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: client } = await supabase
    .from("clients")
    .select("prenom")
    .maybeSingle();
  return client?.prenom ?? "";
}

export default function PageConnexion() {
  const [prenom, setPrenom] = useState<string | null>(null);
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState(false);

  // Au chargement, la page reconnaît un client déjà connecté.
  useEffect(() => {
    lirePrenom().then(setPrenom);
  }, []);

  // Connexion par passkey.
  async function connecter(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEnCours(true);
    setStatut("Confirmez sur votre appareil.");
    try {
      await connecterAvecPasskey();
      setStatut("");
      setPrenom(await lirePrenom());
    } catch (erreur) {
      setStatut(messageErreur(erreur));
    } finally {
      setEnCours(false);
    }
  }

  async function deconnecter() {
    await creerClient().auth.signOut();
    setPrenom(null);
    setStatut("Vous êtes déconnecté.");
  }

  // Affichage, la session en cours ou le bouton de connexion.
  return (
    <main>
      <h1>Connexion</h1>

      {prenom !== null ? (
        <p>
          Bonjour {prenom}, vous êtes connecté.{" "}
          <button type="button" onClick={deconnecter}>
            Se déconnecter
          </button>
        </p>
      ) : (
        <form onSubmit={connecter}>
          <p>Utilisez votre empreinte, votre visage ou votre NIP.</p>
          <button type="submit" disabled={enCours}>
            Se connecter
          </button>
        </form>
      )}

      {/* Messages annoncés par les lecteurs d'écran */}
      <p role="status">{statut}</p>

      <p>
        Pas encore client ? <Link href="/inscription">Ouvrir un compte</Link>
      </p>
      <p>
        Appareil perdu ? <Link href="/recuperation">Récupérer mon compte</Link>
      </p>
    </main>
  );
}
