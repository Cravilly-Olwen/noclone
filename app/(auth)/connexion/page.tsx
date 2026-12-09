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
//   3. La page renvoie vers la page demandée avant la connexion (« suite »), sinon vers l'accueil.
//
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type SubmitEvent } from "react";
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

// Page où revenir après la connexion : l'adresse « suite » si elle est sur ce site, sinon l'accueil.
// Une adresse qui commence par // ou /\ mènerait vers un autre site : elle est ignorée.
function destination(): string {
  const suite = new URLSearchParams(window.location.search).get("suite") ?? "";
  return /^\/(?![/\\])/.test(suite) ? suite : "/accueil";
}

export default function PageConnexion() {
  const [statut, setStatut] = useState("");
  const [enCours, setEnCours] = useState(false);
  const router = useRouter();

  // Un client déjà connecté n'a rien à faire ici : il repart vers sa page.
  useEffect(() => {
    lirePrenom().then((prenom) => {
      if (prenom !== null) router.replace(destination());
    });
  }, [router]);

  // Connexion par passkey.
  async function connecter(evenement: SubmitEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEnCours(true);
    setStatut("Confirmez sur votre appareil.");
    try {
      await connecterAvecPasskey();
      setStatut("Identité confirmée.");
      router.replace(destination());
    } catch (erreur) {
      setStatut(messageErreur(erreur));
    } finally {
      setEnCours(false);
    }
  }

  return (
    <main>
      <h1>Connexion</h1>

      <form onSubmit={connecter}>
        <p>Utilisez votre empreinte, votre visage ou votre NIP.</p>
        <button type="submit" disabled={enCours}>
          Se connecter
        </button>
      </form>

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
