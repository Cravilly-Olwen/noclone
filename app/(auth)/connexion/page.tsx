"use client";

// Page de connexion par passkey.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useRouter } from "next/navigation";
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

// Page où revenir après la connexion : l'adresse « suite » si elle est sur ce site, sinon l'accueil.
// Une adresse qui commence par // ou /\ mènerait vers un autre site : elle est ignorée.
function destination(): string {
  const suite = new URLSearchParams(window.location.search).get("suite") ?? "";
  return /^\/(?![/\\])/.test(suite) ? suite : "/accueil";
}

export default function PageConnexion() {
  const [statut, setStatut] = useState("");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const router = useRouter();

  // Un client déjà connecté n'a rien à faire ici : il repart vers sa page.
  useEffect(() => {
    lirePrenom().then((prenom) => {
      if (prenom !== null) router.replace(destination());
    });
  }, [router]);

  async function connecter(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEnvoiEnCours(true);
    setStatut("Choisissez votre passkey Noclone sur votre appareil.");

    try {
      await connecterAvecPasskey();
      setStatut("Identité confirmée.");
      router.replace(destination());
    } catch (erreur) {
      setStatut(messageErreur(erreur));
    } finally {
      setEnvoiEnCours(false);
    }
  }

  return (
    <main>
      <h1>Se connecter</h1>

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
    </main>
  );
}
