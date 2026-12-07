"use client";

// Page « Est-ce vraiment nous ? » (T34, bonus).
// Pendant un appel qui prétend venir de Noclone, le client vérifie ici si un conseiller
// l'appelle vraiment. Si oui, la page affiche le prénom du conseiller et un code à 4 chiffres
// que celui-ci doit lire. Sinon, elle dit de raccrocher.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { creerClient } from "@/lib/supabase/client";

type Appel = { conseiller: string; code: string; dateFin: string };

// Résultat de la vérification. undefined tant qu'on n'a pas vérifié, null sans appel en cours.
type Resultat = Appel | null | undefined;

// Appel en cours d'un conseiller Noclone vers le client connecté, ou null.
// Le RLS ne renvoie que les appels destinés à ce client.
async function lireAppelEnCours(): Promise<Appel | null> {
  const { data, error } = await creerClient()
    .from("appels_banque")
    .select("conseiller, code, date_fin")
    .gt("date_fin", new Date().toISOString())
    .order("date_debut", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data
    ? { conseiller: data.conseiller, code: data.code, dateFin: data.date_fin }
    : null;
}

export default function PageEstCeVraimentNous() {
  // null tant que la page n'a pas vérifié la session.
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [resultat, setResultat] = useState<Resultat>();
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    creerClient()
      .auth.getSession()
      .then(({ data }) => setConnecte(data.session !== null));
  }, []);

  async function verifier() {
    setEnCours(true);
    setErreur("");
    try {
      setResultat(await lireAppelEnCours());
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  // Démonstration seulement, un conseiller Noclone « appelle » le client pendant 5 minutes.
  async function simulerAppel() {
    const { error } = await creerClient().rpc("simuler_appel_banque");
    if (error) return setErreur(error.message);
    setResultat(undefined);
  }

  async function terminerAppel() {
    const { error } = await creerClient().rpc("terminer_appel_banque");
    if (error) return setErreur(error.message);
    setResultat(undefined);
  }

  if (connecte === null) return null;

  if (!connecte) {
    return (
      <main>
        <h1>Est-ce vraiment nous ?</h1>
        <p>
          Connectez-vous pour vérifier si Noclone vous appelle vraiment.{" "}
          <Link href="/connexion?suite=/est-ce-vraiment-nous">
            Se connecter
          </Link>
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Est-ce vraiment nous ?</h1>
      <p>
        Quelqu&apos;un vous appelle de la part de Noclone ? Avant de répondre à
        ses questions, vérifiez ici. Le numéro affiché sur votre téléphone peut
        être falsifié, cette page non.
      </p>

      <Button onClick={verifier} disabled={enCours}>
        Vérifier l&apos;appel en cours
      </Button>

      {erreur && <p role="alert">{erreur}</p>}

      {resultat && (
        <section role="status">
          <h2>Oui, c&apos;est bien Noclone</h2>
          <p>
            <strong>{resultat.conseiller}</strong>, de l&apos;équipe Noclone,
            vous appelle en ce moment.
          </p>
          <p>
            Demandez-lui de vous lire son code. Il doit être{" "}
            <strong>{resultat.code}</strong>. S&apos;il ne le connaît pas,
            raccrochez.
          </p>
          <p>
            Même un vrai conseiller ne vous demandera jamais votre code de
            récupération, ni de déplacer votre argent vers un « compte sécurisé
            ».
          </p>
          <Button variant="secondary" onClick={terminerAppel}>
            J&apos;ai raccroché
          </Button>
        </section>
      )}

      {resultat === null && (
        <section role="alert">
          <h2>Non, personne chez Noclone ne vous appelle</h2>
          <p>
            <strong>Raccrochez.</strong> Cet appel ne vient pas de Noclone, même
            si le numéro affiché est le nôtre.
          </p>
          <ul>
            <li>Ne donnez aucun code et ne déplacez pas votre argent.</li>
            <li>N&apos;installez aucune application à sa demande.</li>
            <li>
              En cas de doute, rappelez Noclone vous-même au numéro inscrit au
              dos de votre carte.
            </li>
          </ul>
        </section>
      )}

      <section>
        <h2>Démonstration</h2>
        <p>
          Noclone est une banque fictive, sans vrais conseillers. Ce bouton
          simule l&apos;appel d&apos;un conseiller pendant 5 minutes, pour
          montrer le cas d&apos;un vrai appel.
        </p>
        <Button variant="secondary" onClick={simulerAppel}>
          Simuler un appel de Noclone
        </Button>
      </section>
    </main>
  );
}
