"use client";

// Page d'ouverture de compte par passkey.
//
// Pourquoi une passkey dès l'inscription ?
// Le client ne choisit jamais de mot de passe. Son appareil crée une passkey, protégée
// par son empreinte, son visage ou son NIP, et la clé privée ne quitte jamais l'appareil.
//
// Déroulement
//   1. Le client donne son prénom, son nom et son courriel.
//      Un courriel déjà utilisé est refusé avant la création de la passkey.
//   2. L'appareil crée la passkey, la fonction Edge la vérifie, puis crée le compte,
//      la fiche client et les comptes de démonstration.
//   3. La session s'ouvre et le client arrive directement sur son accueil.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { inscrireAvecPasskey, messageErreur } from "@/lib/webauthn";

export default function PageInscription() {
  const router = useRouter();
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState(false);

  // Ouverture du compte avec les champs du formulaire.
  async function inscrire(evenement: SubmitEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = new FormData(evenement.currentTarget);
    setEnCours(true);
    setStatut("Confirmez sur votre appareil.");
    try {
      await inscrireAvecPasskey({
        prenom: String(formulaire.get("prenom")),
        nom: String(formulaire.get("nom")),
        courriel: String(formulaire.get("courriel")),
      });
      // On remplace l'inscription dans l'historique pour que le retour arrière ne ramène pas au formulaire
      router.replace("/accueil");
    } catch (erreur) {
      setStatut(messageErreur(erreur));
      setEnCours(false);
    }
  }

  // Affichage du formulaire. Les limites de longueur sont aussi vérifiées par le serveur.
  return (
    <main>
      <h1>Ouvrir un compte</h1>
      <p>
        Aucun mot de passe. Votre appareil crée une passkey, protégée par votre
        empreinte, votre visage ou votre NIP.
      </p>

      <form onSubmit={inscrire}>
        <label htmlFor="prenom">Prénom</label>
        <input
          id="prenom"
          name="prenom"
          autoComplete="given-name"
          maxLength={50}
          required
        />

        <label htmlFor="nom">Nom</label>
        <input
          id="nom"
          name="nom"
          autoComplete="family-name"
          maxLength={50}
          required
        />

        <label htmlFor="courriel">Courriel</label>
        <input
          id="courriel"
          name="courriel"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />

        <button type="submit" disabled={enCours}>
          Ouvrir mon compte
        </button>
        {/* Messages annoncés par les lecteurs d'écran */}
        <p role="status">{statut}</p>
      </form>

      <p>
        Déjà client ? <Link href="/connexion">Se connecter</Link>
      </p>
    </main>
  );
}
