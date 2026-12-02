"use client";

// Page d'inscription.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function PageInscription() {
  const [statut, setStatut] = useState("");

  // Provisoire, en attendant les passkeys (étape 5).
  function inscrire(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setStatut("Bientôt disponible.");
  }

  return (
    <main>
      <h1>Ouvrir un compte</h1>
      <p>
        Aucun mot de passe à inventer. À la dernière étape, votre appareil crée
        une passkey que vous confirmez avec votre empreinte, votre visage ou
        votre NIP.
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

        <button type="submit">Créer ma passkey</button>
        {/* Zone de messages, annoncée par les lecteurs d'écran */}
        <p role="status">{statut}</p>
      </form>

      <p>
        Déjà client ? <Link href="/connexion">Se connecter</Link>
      </p>
    </main>
  );
}
