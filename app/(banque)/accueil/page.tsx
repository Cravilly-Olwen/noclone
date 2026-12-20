"use client";

// Tableau de bord, la page d'arrivée après la connexion.
// Les soldes des comptes et des coffres, les virements en cours et des raccourcis vers les autres pages.
// Une demande de retrait d'un coffre s'affiche en alerte, pour que le client la voie tout de suite.
// Une ouverture avec le code de détresse des 7 derniers jours aussi. Le serveur la cache en détresse.
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  formaterJour,
  formaterMoment,
  formaterMontant,
  LigneOperation,
  ListeOperations,
  nomDansPhrase,
} from "@/components/banque/Operations";
import { Badge } from "@/components/ui/Badge";
import { decrireAppareil } from "@/lib/appareil";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Compte = { id: string; nom: string; type: string; soldeCents: number };
type Retrait = {
  id: string;
  coffreId: string;
  montantCents: number;
  dateDemande: string;
  appareil: string;
};
type Ouverture = { id: string; date: string; appareil: string };
type Operation = {
  id: number;
  compteId: string;
  libelle: string;
  montantCents: number;
  date: string;
};
type Donnees = {
  prenom: string;
  comptes: Compte[];
  dernieres: Operation[];
  retraits: Retrait[];
  ouvertures: Ouverture[];
  envoisEnAttente: number;
  aRecevoir: number;
  aApprouver: number;
};

// Le layout (banque) garantit déjà une session ouverte.
async function lireDonnees(): Promise<Donnees> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  // Les virements échus sont exécutés d'abord, pour que les soldes soient à jour.
  await supabase.rpc("executer_virements_echus").throwOnError();

  const [
    fiche,
    comptes,
    operations,
    virements,
    entrants,
    aApprouver,
    retraits,
    ouvertures,
  ] = await Promise.all([
    // Le RLS laisse aussi lire la fiche des amis : on filtre sur soi.
    supabase
      .from("clients")
      .select("prenom")
      .eq("id", session?.user.id ?? "")
      .single()
      .throwOnError(),
    supabase
      .from("comptes")
      .select("id, nom, type")
      .order("date_creation")
      .throwOnError(),
    supabase
      .from("operations")
      .select("id, compte_id, libelle, montant_cents, date_operation")
      .order("date_operation", { ascending: false })
      .order("id", { ascending: false })
      .throwOnError(),
    supabase
      .from("virements")
      .select("id")
      .eq("statut", "en_attente")
      .throwOnError(),
    supabase.rpc("virements_entrants").throwOnError(),
    supabase.rpc("virements_a_approuver").throwOnError(),
    supabase
      .from("retraits_coffre")
      .select("id, coffre_id, montant_cents, date_demande, appareil")
      .eq("statut", "en_attente")
      .order("date_demande")
      .throwOnError(),
    supabase
      .from("ouvertures_detresse")
      .select("id, date, appareil")
      .gte("date", new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString())
      .order("date", { ascending: false })
      .throwOnError(),
  ]);

  return {
    prenom: fiche.data.prenom,
    comptes: comptes.data.map((c) => ({
      id: c.id,
      nom: c.nom,
      type: c.type,
      soldeCents: operations.data
        .filter((o) => o.compte_id === c.id)
        .reduce((total, o) => total + o.montant_cents, 0),
    })),
    // Les 5 opérations les plus récentes, tous comptes confondus
    dernieres: operations.data.slice(0, 5).map((o) => ({
      id: o.id,
      compteId: o.compte_id,
      libelle: o.libelle,
      montantCents: o.montant_cents,
      date: o.date_operation,
    })),
    retraits: retraits.data.map((r) => ({
      id: r.id,
      coffreId: r.coffre_id,
      montantCents: r.montant_cents,
      dateDemande: r.date_demande,
      appareil: r.appareil,
    })),
    ouvertures: ouvertures.data,
    envoisEnAttente: virements.data.length,
    aRecevoir: (entrants.data as unknown[]).length,
    aApprouver: (aApprouver.data as unknown[]).length,
  };
}

export default function PageAccueil() {
  const [donnees, setDonnees] = useState<Donnees>();
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  if (!donnees && !erreur) return null;

  return (
    <main>
      <h1>Bonjour {donnees?.prenom}</h1>
      <p>Voici où en sont vos comptes.</p>

      {erreur && <p role="alert">{erreur}</p>}

      {donnees && donnees.ouvertures.length > 0 && (
        <section role="alert">
          <h2>Ouverture avec le code de détresse</h2>
          <ul>
            {donnees.ouvertures.map((o) => (
              <li key={o.id}>
                Votre espace a été ouvert avec le code de détresse le{" "}
                {formaterMoment(o.date)} depuis {decrireAppareil(o.appareil)}.
              </li>
            ))}
          </ul>
          <p>
            Si vous êtes en sécurité, vérifiez vos comptes et changez vos codes
            si besoin.
          </p>
          <Link href="/parametres/securite">Voir la page Sécurité</Link>
        </section>
      )}

      {donnees && donnees.retraits.length > 0 && (
        <section role="alert">
          <h2>Retrait de coffre demandé</h2>
          <ul>
            {donnees.retraits.map((r) => (
              <li key={r.id}>
                Retrait de {formaterMontant(r.montantCents)} du coffre{" "}
                {donnees.comptes.find((c) => c.id === r.coffreId)?.nom}, demandé
                le {formaterMoment(r.dateDemande)} depuis{" "}
                {decrireAppareil(r.appareil)}. Si ce n&apos;est pas vous,
                annulez-le.
              </li>
            ))}
          </ul>
          <Link href="/coffres">Voir mes coffres</Link>
        </section>
      )}

      {donnees && donnees.aApprouver > 0 && (
        <section role="alert">
          <h2>Un proche attend votre accord</h2>
          <p>
            {donnees.aApprouver} virement(s) attendent votre accord d&apos;ange
            gardien.
          </p>
          <Link href="/parametres/ange-gardien">Voir les virements</Link>
        </section>
      )}

      <section>
        <h2>Mes comptes</h2>
        <ul className={styles.comptes}>
          {donnees?.comptes.map((c) => (
            <li key={c.id}>
              {/* Tout le bloc du compte mène à son historique */}
              <Link href={`/comptes/${c.id}`} className={styles.compte}>
                <span className={styles.nom}>
                  {c.nom}
                  {c.type === "coffre" &&
                    (donnees.retraits.some((r) => r.coffreId === c.id) ? (
                      <Badge tone="warning">Retrait demandé</Badge>
                    ) : (
                      <Badge tone="success">Verrouillé</Badge>
                    ))}
                </span>
                <strong className={styles.solde}>
                  {formaterMontant(c.soldeCents)}
                </strong>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {donnees && donnees.dernieres.length > 0 && (
        <section aria-labelledby="dernieres">
          <h2 id="dernieres">Dernières opérations</h2>
          <ListeOperations>
            {donnees.dernieres.map((o) => (
              <LigneOperation
                key={o.id}
                libelle={o.libelle}
                detail={`${donnees.comptes.find((c) => c.id === o.compteId)?.nom ?? ""}, ${formaterJour(o.date)}`}
                montantCents={o.montantCents}
              />
            ))}
          </ListeOperations>
          <ul className={styles.historiques}>
            {donnees.comptes.map((c) => (
              <li key={c.id}>
                <Link href={`/comptes/${c.id}`}>
                  Voir l&apos;historique du {nomDansPhrase(c)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {donnees && donnees.envoisEnAttente + donnees.aRecevoir > 0 && (
        <section>
          <h2>Virements en cours</h2>
          <ul>
            {donnees.envoisEnAttente > 0 && (
              <li>
                {donnees.envoisEnAttente} virement(s) envoyé(s) en attente :
                vous pouvez encore les annuler.
              </li>
            )}
            {donnees.aRecevoir > 0 && (
              <li>{donnees.aRecevoir} virement(s) à recevoir.</li>
            )}
          </ul>
          <Link href="/virements">Voir mes virements</Link>
        </section>
      )}

      <section>
        <h2>Raccourcis</h2>
        <ul>
          <li>
            <Link href="/virements">Faire un virement</Link>
          </li>
          <li>
            <Link href="/coffres">Ranger de l&apos;argent dans un coffre</Link>
          </li>
          <li>
            <Link href="/cartes">Créer ou bloquer une carte ?</Link>
          </li>
          <li>
            <Link href="/amis/check">Faire un Check avec un ami</Link>
          </li>
          <li>
            <Link href="/quittes">Partager une dépense</Link>
          </li>
          <li>
            <Link href="/est-ce-vraiment-nous">
              Quelqu&apos;un dit vous appeler de la part de Noclone ?
            </Link>
          </li>
          <li>
            <Link href="/parametres/securite">Gérer mes passkeys</Link>
          </li>
          <li>
            <Link href="/parametres/ange-gardien">
              Choisir un ange gardien pour mes gros virements
            </Link>
          </li>
        </ul>
      </section>
    </main>
  );
}
