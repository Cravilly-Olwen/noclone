"use client";

// Coffres à retardement pour l'épargne (T16).
//
// Pourquoi des coffres ?
// Un pirate qui prend le compte veut le vider avant que le client ne remarque quoi que ce soit.
// L'argent d'un coffre est séparé du compte courant et n'en sort qu'après un délai de 3 jours.
// Le client est prévenu dès la demande, sur cette page et sur l'accueil, et peut l'annuler.
//
// Déroulement
//   1. Le client crée un coffre, puis y range de l'argent depuis son compte chèques ou épargne.
//   2. Il demande un retrait avec sa passkey, qui signe le coffre et le montant.
//   3. Le retrait s'ouvre après 3 jours, 3 minutes en démonstration, sur le compte chèques.
//   4. Pendant ce délai, il peut annuler la demande sans passkey.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  formaterMoment,
  formaterMontant,
} from "@/components/banque/Operations";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Timer } from "@/components/ui/Timer";
import champ from "@/components/ui/Field.module.css";
import { decrireAppareil } from "@/lib/appareil";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Retrait = {
  id: string;
  coffreId: string;
  montantCents: number;
  dateDemande: string;
  dateOuverture: string;
  appareil: string;
};
type Compte = {
  id: string;
  nom: string;
  type: "cheque" | "epargne" | "coffre" | "factice";
  soldeCents: number;
  // Solde moins ce qui est déjà réservé, virements en attente ou retraits demandés
  disponibleCents: number;
};
type Donnees = { comptes: Compte[]; retraits: Retrait[] };

const maximumCoffres = 5;

// Comptes du client avec leur solde, et retraits de coffre en attente
// Les virements et les retraits échus sont d'abord exécutés.
async function lireDonnees(): Promise<Donnees> {
  const supabase = creerClient();
  await supabase.rpc("executer_virements_echus").throwOnError();

  const [comptes, operations, virements, retraits] = await Promise.all([
    supabase
      .from("comptes")
      .select("id, nom, type")
      .order("date_creation")
      .throwOnError(),
    supabase
      .from("operations")
      .select("compte_id, montant_cents")
      .throwOnError(),
    supabase
      .from("virements")
      .select("compte_id, montant_cents")
      .eq("statut", "en_attente")
      .throwOnError(),
    supabase
      .from("retraits_coffre")
      .select(
        "id, coffre_id, montant_cents, date_demande, date_ouverture, appareil",
      )
      .eq("statut", "en_attente")
      .order("date_demande")
      .throwOnError(),
  ]);

  const somme = (lignes: { montant_cents: number }[]) =>
    lignes.reduce((total, l) => total + l.montant_cents, 0);

  return {
    comptes: comptes.data.map((c) => {
      const solde = somme(operations.data.filter((o) => o.compte_id === c.id));
      const reserve =
        somme(virements.data.filter((v) => v.compte_id === c.id)) +
        somme(retraits.data.filter((r) => r.coffre_id === c.id));
      return {
        id: c.id,
        nom: c.nom,
        type: c.type,
        soldeCents: solde,
        disponibleCents: solde - reserve,
      };
    }),
    retraits: retraits.data.map((r) => ({
      id: r.id,
      coffreId: r.coffre_id,
      montantCents: r.montant_cents,
      dateDemande: r.date_demande,
      dateOuverture: r.date_ouverture,
      appareil: r.appareil,
    })),
  };
}

// Montant saisi en dollars, converti en cents, ou 0 si la saisie est invalide
const enCents = (saisie: string) =>
  Math.round(Number(saisie.replace(",", ".")) * 100) || 0;

export default function PageCoffres() {
  const [donnees, setDonnees] = useState<Donnees>();
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);

  // Nouveau coffre
  const [nom, setNom] = useState("");
  // Argent à ranger
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [montantRange, setMontantRange] = useState("");
  // Retrait
  const [coffreRetrait, setCoffreRetrait] = useState("");
  const [montantRetrait, setMontantRetrait] = useState("");

  const recharger = useCallback(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  useEffect(recharger, [recharger]);

  // Si l'horloge de l'appareil avance, un retrait échu peut ne pas être encore exécuté
  // On recharge alors toutes les cinq secondes jusqu'à son ouverture
  useEffect(() => {
    const enRetard = donnees?.retraits.some(
      (r) => new Date(r.dateOuverture).getTime() <= Date.now(),
    );
    if (!enRetard) return;
    const minuterie = setTimeout(recharger, 5000);
    return () => clearTimeout(minuterie);
  }, [donnees, recharger]);

  // On lance une action, puis on affiche son résultat et on relit les données
  async function agir(
    action: () => PromiseLike<{ error: Error | null }>,
    reussite: string,
  ) {
    setEnvoi(true);
    setErreur("");
    setMessage("");
    const { error } = await action();
    setEnvoi(false);
    if (error) {
      setErreur(error.message);
      return false;
    }
    setMessage(reussite);
    recharger();
    return true;
  }

  if (!donnees && !erreur) return null;

  const comptes = donnees?.comptes ?? [];
  const coffres = comptes.filter((c) => c.type === "coffre");
  const courants = comptes.filter((c) => c.type !== "coffre");
  const retraits = donnees?.retraits ?? [];
  const montantRangeCents = enCents(montantRange);
  const montantRetraitCents = enCents(montantRetrait);

  // La passkey signe exactement ces détails, et la fonction SQL vérifie les mêmes
  const detailsRetrait = {
    coffre: coffreRetrait,
    montant_cents: montantRetraitCents,
  };

  async function creer() {
    const cree = await agir(
      () => creerClient().rpc("creer_coffre", { nom_coffre: nom.trim() }),
      `Coffre « ${nom.trim()} » créé.`,
    );
    if (cree) setNom("");
  }

  async function ranger() {
    const range = await agir(
      () =>
        creerClient().rpc("transferer_entre_comptes", {
          compte_source: source,
          compte_destination: destination,
          montant: montantRangeCents,
        }),
      `${formaterMontant(montantRangeCents)} rangés dans le coffre.`,
    );
    if (range) setMontantRange("");
  }

  async function demanderRetrait(confirmationId: string) {
    const demande = await agir(
      () =>
        creerClient().rpc("demander_retrait_coffre", {
          id_confirmation: confirmationId,
          coffre: detailsRetrait.coffre,
          montant: detailsRetrait.montant_cents,
        }),
      "Retrait demandé. Le coffre s'ouvre dans 3 jours.",
    );
    if (demande) setMontantRetrait("");
  }

  function annuler(id: string) {
    agir(
      () => creerClient().rpc("annuler_retrait_coffre", { id_retrait: id }),
      "Demande de retrait annulée. L'argent reste dans le coffre.",
    );
  }

  return (
    <main>
      <h1>Mes coffres</h1>
      <p>
        L&apos;argent d&apos;un coffre est séparé de vos comptes. Un retrait
        s&apos;ouvre seulement après 3 jours, et vous pouvez l&apos;annuler
        pendant tout ce délai.
      </p>

      {erreur && <p role="alert">{erreur}</p>}
      <p role="status">{message}</p>

      <section aria-labelledby="liste-coffres">
        <h2 id="liste-coffres">Coffres</h2>
        {coffres.length === 0 ? (
          <p>Vous n&apos;avez pas encore de coffre.</p>
        ) : (
          <ul className={styles.coffres}>
            {coffres.map((coffre) => {
              const demandes = retraits.filter((r) => r.coffreId === coffre.id);
              return (
                <li key={coffre.id}>
                  <div className={styles.tete}>
                    <strong>{coffre.nom}</strong>
                    {demandes.length > 0 ? (
                      <Badge tone="warning">Retrait demandé</Badge>
                    ) : (
                      <Badge tone="success">Verrouillé</Badge>
                    )}
                  </div>
                  <p className={styles.montant}>
                    {formaterMontant(coffre.soldeCents)}
                  </p>
                  {demandes.map((r) => (
                    <div key={r.id} className={styles.retrait}>
                      <p>
                        Retrait de {formaterMontant(r.montantCents)}.
                        S&apos;ouvre dans{" "}
                        <Timer
                          end={new Date(r.dateOuverture).getTime()}
                          onEnd={recharger}
                        />
                      </p>
                      <p className={styles.note}>
                        Demandé le {formaterMoment(r.dateDemande)} depuis{" "}
                        {decrireAppareil(r.appareil)}.
                      </p>
                      <Button
                        variant="secondary"
                        disabled={envoi}
                        onClick={() => annuler(r.id)}
                      >
                        Annuler la demande
                      </Button>
                    </div>
                  ))}
                  <Link href={`/comptes/${coffre.id}`}>
                    Voir l&apos;historique du coffre {coffre.nom}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {coffres.length > 0 && (
        <section aria-labelledby="titre-ranger">
          <h2 id="titre-ranger">Ranger de l&apos;argent</h2>
          <p>Le transfert vers un coffre est immédiat.</p>
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="source">Depuis le compte</label>
            <select
              id="source"
              className={champ.input}
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="">Choisissez un compte</option>
              {courants.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}, {formaterMontant(c.disponibleCents)} disponibles
                </option>
              ))}
            </select>
            <label htmlFor="destination">Vers le coffre</label>
            <select
              id="destination"
              className={champ.input}
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
            >
              <option value="">Choisissez un coffre</option>
              {coffres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
            <Field
              label="Montant à ranger en dollars"
              inputMode="decimal"
              placeholder="25,00"
              value={montantRange}
              onChange={(e) => setMontantRange(e.target.value)}
            />
            <Button
              variant="secondary"
              disabled={
                source === "" ||
                destination === "" ||
                montantRangeCents < 1 ||
                envoi
              }
              onClick={ranger}
            >
              Ranger dans le coffre
            </Button>
          </form>
        </section>
      )}

      {coffres.length > 0 && (
        <section aria-labelledby="titre-retrait">
          <h2 id="titre-retrait">Demander un retrait</h2>
          <p>
            L&apos;argent arrive sur votre compte chèques 3 jours après la
            demande. Votre passkey confirme le coffre et le montant.
          </p>
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="coffre-retrait">Coffre à ouvrir</label>
            <select
              id="coffre-retrait"
              className={champ.input}
              value={coffreRetrait}
              onChange={(e) => setCoffreRetrait(e.target.value)}
            >
              <option value="">Choisissez un coffre</option>
              {coffres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}, {formaterMontant(c.disponibleCents)} disponibles
                </option>
              ))}
            </select>
            <Field
              label="Montant à retirer en dollars"
              inputMode="decimal"
              placeholder="25,00"
              value={montantRetrait}
              onChange={(e) => setMontantRetrait(e.target.value)}
            />
            <ConfirmationPasskey
              operation="ouvrir-coffre"
              details={detailsRetrait}
              disabled={
                coffreRetrait === "" || montantRetraitCents < 1 || envoi
              }
              onConfirmation={demanderRetrait}
            >
              Demander le retrait
            </ConfirmationPasskey>
          </form>
        </section>
      )}

      <section aria-labelledby="titre-nouveau">
        <h2 id="titre-nouveau">Nouveau coffre</h2>
        <form onSubmit={(e) => e.preventDefault()}>
          <Field
            label="Nom du coffre"
            hint={`De 1 à 30 caractères, ${maximumCoffres} coffres au plus`}
            maxLength={30}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
          />
          {coffres.length >= maximumCoffres && (
            <p>Vous avez déjà {maximumCoffres} coffres, le maximum.</p>
          )}
          <Button
            variant="secondary"
            disabled={
              nom.trim() === "" || coffres.length >= maximumCoffres || envoi
            }
            onClick={creer}
          >
            Créer le coffre
          </Button>
        </form>
      </section>
    </main>
  );
}
