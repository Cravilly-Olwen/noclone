"use client";

// Page de récupération du compte.
//
// Pour qui ?
// Le client qui a perdu toutes ses passkeys, par exemple après le vol de son téléphone.
//
// Pourquoi un code de récupération et pas un lien par courriel ?
// Un pirate qui contrôle la boîte courriel du client prendrait alors son compte.
// Le code est généré dans la page Sécurité, noté sur papier, et ne sert qu'une seule fois.
//
// Déroulement
//   1. Le client donne son courriel et son code. Un courriel ou un code faux donnent
//      toujours le même message, pour ne pas révéler qui a un compte.
//   2. L'appareil crée une nouvelle passkey, la fonction Edge la vérifie et la session s'ouvre.
//   3. Le client arrive sur la page Sécurité pour supprimer la passkey de l'appareil perdu.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import { messageErreur, recupererCompte } from "@/lib/webauthn";

export default function PageRecuperation() {
  const router = useRouter();
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState(false);

  // Récupération avec le courriel et le code saisis.
  async function recuperer(evenement: SubmitEvent<HTMLFormElement>) {
    evenement.preventDefault();
    const formulaire = new FormData(evenement.currentTarget);
    setEnCours(true);
    setStatut("Confirmez sur votre appareil.");
    try {
      await recupererCompte(
        String(formulaire.get("courriel")),
        String(formulaire.get("code")),
      );
      router.push("/parametres/securite");
    } catch (erreur) {
      setStatut(messageErreur(erreur));
      setEnCours(false);
    }
  }

  // Affichage du formulaire.
  return (
    <main>
      <h1>Récupérer mon compte</h1>
      <p>
        Appareil perdu ? Entrez votre courriel et votre code de récupération,
        puis créez une nouvelle passkey sur cet appareil.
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

        <button type="submit" disabled={enCours}>
          Récupérer mon compte
        </button>
        {/* Messages annoncés par les lecteurs d'écran */}
        <p role="status">{statut}</p>
      </form>

      <p>
        Sans code de récupération, votre compte ne peut pas être rouvert.
        C&apos;est ce qui le protège.
      </p>
      <p>
        <Link href="/connexion">Retour à la connexion</Link>
      </p>
    </main>
  );
}
