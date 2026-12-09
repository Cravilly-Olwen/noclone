"use client";

// Vérification d'un appel qui prétend venir de Noclone (T34, bonus).
//
// Pourquoi ce composant ?
// Dans la fraude au faux conseiller, l'escroc appelle en affichant le vrai numéro de la banque
// et demande un code ou un virement vers un "compte sécurisé". Le numéro affiché peut être
// falsifié, mais pas cette vérification, qui lit la base de Noclone avec la session du client.
//
// Déroulement
//   1. Pendant l'appel, le client clique sur "Vérifier l'appel en cours".
//   2. S'il existe un appel en cours vers lui, le composant affiche le prénom du conseiller
//      et un code à 4 chiffres que le conseiller doit lire. Sinon, il dit de raccrocher.
//   3. "J'ai raccroché" termine l'appel (fonction SQL terminer_appel_banque).
//
// Démonstration
// Noclone n'a pas de vrais conseillers. Le bouton "Simuler un appel de Noclone"
// crée un appel de 5 minutes (fonction SQL simuler_appel_banque), pour montrer le cas d'un vrai appel.
//
// Le composant suppose que le client est connecté. La page qui l'affiche s'en occupe.

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { creerClient } from "@/lib/supabase/client";

type Appel = { conseiller: string; code: string };

// Lecture de l'appel en cours vers le client connecté, ou null.
// Le RLS ne renvoie que les appels destinés à ce client.
async function lireAppelEnCours(): Promise<Appel | null> {
  const { data, error } = await creerClient()
    .from("appels_banque")
    .select("conseiller, code")
    .gt("date_fin", new Date().toISOString())
    .order("date_debut", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export function EstCeVraimentNous() {
  // undefined tant qu'on n'a pas vérifié, null sans appel en cours.
  const [appel, setAppel] = useState<Appel | null>();
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  // Actions
  // verifier lit l'appel en cours. simuler et terminer appellent une fonction SQL,
  // puis effacent l'ancien résultat pour que le client vérifie à nouveau.

  async function verifier() {
    setEnCours(true);
    setErreur("");
    try {
      setAppel(await lireAppelEnCours());
    } catch (e) {
      setErreur((e as Error).message);
    } finally {
      setEnCours(false);
    }
  }

  async function appelerFonction(fonction: string) {
    const { error } = await creerClient().rpc(fonction);
    if (error) return setErreur(error.message);
    setAppel(undefined);
  }

  // Affichage
  // Le bouton de vérification, puis le résultat (oui ou non), puis la démonstration.

  return (
    <>
      <p>
        Quelqu&apos;un vous appelle de la part de Noclone ? Vérifiez ici avant
        de répondre. Le numéro affiché peut être falsifié, cette page non.
      </p>

      <Button onClick={verifier} disabled={enCours}>
        Vérifier l&apos;appel en cours
      </Button>

      {erreur && <p role="alert">{erreur}</p>}

      {appel && (
        <section role="status">
          <h2>Oui, c&apos;est bien Noclone</h2>
          <p>
            <strong>{appel.conseiller}</strong>, de l&apos;équipe Noclone, vous
            appelle.
          </p>
          <p>
            Demandez-lui son code. Il doit être <strong>{appel.code}</strong>.
            Sinon, raccrochez.
          </p>
          <p>
            Noclone ne vous demandera jamais votre code de récupération, ni de
            déplacer votre argent.
          </p>
          <Button
            variant="secondary"
            onClick={() => appelerFonction("terminer_appel_banque")}
          >
            J&apos;ai raccroché
          </Button>
        </section>
      )}

      {appel === null && (
        <section role="alert">
          <h2>Non, personne chez Noclone ne vous appelle</h2>
          <p>
            <strong>Raccrochez.</strong> Cet appel ne vient pas de Noclone, même
            si le numéro affiché est le nôtre.
          </p>
          <ul>
            <li>Ne donnez aucun code.</li>
            <li>Ne déplacez pas votre argent.</li>
            <li>N&apos;installez aucune application.</li>
            <li>
              En cas de doute, rappelez-nous au numéro au dos de votre carte.
            </li>
          </ul>
        </section>
      )}

      <section>
        <h2>Démonstration</h2>
        <p>
          Noclone est une banque fictive. Ce bouton simule l&apos;appel
          d&apos;un conseiller pendant 5 minutes.
        </p>
        <Button
          variant="secondary"
          onClick={() => appelerFonction("simuler_appel_banque")}
        >
          Simuler un appel de Noclone
        </Button>
      </section>
    </>
  );
}
