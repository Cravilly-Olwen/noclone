"use client";

// Page de récupération du compte (T15).
// Pour le client qui a perdu toutes ses passkeys, par exemple après le vol de son téléphone.
// Avec son courriel et son code de récupération noté sur papier, il crée une nouvelle passkey
// sur cet appareil, puis arrive sur la page Sécurité pour retirer l'ancienne.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { messageErreur, recupererCompte } from "@/lib/webauthn";

export default function PageRecuperation() {
  const router = useRouter();
  const [statut, setStatut] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);

  async function recuperer(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = new FormData(evenement.currentTarget);
    setEnvoiEnCours(true);
    setStatut(
      "Créez votre nouvelle passkey avec votre empreinte, votre visage ou votre NIP.",
    );

    try {
      await recupererCompte(
        String(formulaire.get("courriel")),
        String(formulaire.get("code")),
      );
      router.push("/parametres/securite");
    } catch (erreur) {
      setStatut(messageErreur(erreur));
      setEnvoiEnCours(false);
    }
  }

  return (
    <main>
      <h1>Récupérer mon compte</h1>
      <p>
        Vous avez perdu l’appareil qui contenait votre passkey ? Entrez votre
        courriel et le code de récupération que vous avez noté. Vous créerez
        ensuite une nouvelle passkey sur cet appareil.
      </p>

      <form onSubmit={recuperer}>
        <label htmlFor="courriel">Courriel</label>
        <input
          id="courriel"
          name="courriel"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />

        <label htmlFor="code">Code de récupération</label>
        <input
          id="code"
          name="code"
          autoComplete="off"
          spellCheck={false}
          placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXXX"
          maxLength={40}
          required
        />

        <button type="submit" disabled={envoiEnCours}>
          Créer une nouvelle passkey
        </button>
        {/* Zone de messages, annoncée par les lecteurs d'écran */}
        <p role="status">{statut}</p>
      </form>

      <p>
        Pas de code de récupération ? Pour votre sécurité, Noclone ne peut pas
        rouvrir votre compte autrement.
      </p>
      <p>
        <Link href="/connexion">Retour à la connexion</Link>
      </p>
    </main>
  );
}
