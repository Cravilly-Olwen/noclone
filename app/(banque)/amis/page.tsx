"use client";

// Page des amis checkés et des demandes d'argent signées (T15).
// Un client demande de l'argent à un ami checké et signe la demande avec sa passkey.
// Il obtient un lien à envoyer à son ami, par exemple sur Instagram ou Snapchat.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/ConfirmationPasskey";
import { creerClient } from "@/lib/supabase/client";

type Ami = { id: string; prenom: string; nom: string; dateCheck: string };
type Demande = {
  id: string;
  auteurId: string;
  destinataireId: string;
  montantCents: number;
  motif: string;
};
type Donnees = { clientId: string; amis: Ami[]; demandes: Demande[] };

// Montant en dollars canadiens, par exemple 25,00 $.
function formaterMontant(cents: number): string {
  return (cents / 100).toLocaleString("fr-CA", {
    style: "currency",
    currency: "CAD",
  });
}

// Amis checkés et demandes d'argent du client connecté, ou null sans session.
// Le RLS ne renvoie que ses propres amis, leur fiche et ses propres demandes.
async function lireDonnees(): Promise<Donnees | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: lignesAmis, error } = await supabase
    .from("amis")
    .select("ami_id, date_check")
    .order("date_check", { ascending: false });
  if (error) throw new Error(error.message);

  // Prénom et nom des amis, lisibles grâce au RLS une fois le Check fait.
  const { data: fiches, error: erreurFiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      lignesAmis.map((ligne) => ligne.ami_id),
    );
  if (erreurFiches) throw new Error(erreurFiches.message);

  const { data: lignesDemandes, error: erreurDemandes } = await supabase
    .from("demandes_argent")
    .select("id, auteur_id, destinataire_id, montant_cents, motif")
    .order("date_creation", { ascending: false });
  if (erreurDemandes) throw new Error(erreurDemandes.message);

  return {
    clientId: session.user.id,
    amis: lignesAmis.map((ligne) => {
      const fiche = fiches.find((f) => f.id === ligne.ami_id);
      return {
        id: ligne.ami_id,
        prenom: fiche?.prenom ?? "",
        nom: fiche?.nom ?? "",
        dateCheck: ligne.date_check,
      };
    }),
    demandes: lignesDemandes.map((ligne) => ({
      id: ligne.id,
      auteurId: ligne.auteur_id,
      destinataireId: ligne.destinataire_id,
      montantCents: ligne.montant_cents,
      motif: ligne.motif,
    })),
  };
}

export default function PageAmis() {
  // undefined pendant le chargement, null sans session.
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [erreur, setErreur] = useState("");

  // Formulaire de demande d'argent.
  const [destinataire, setDestinataire] = useState("");
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [lienDemande, setLienDemande] = useState("");

  function recharger() {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }

  useEffect(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  // Montant saisi en dollars, converti en cents. 0 si la saisie est invalide.
  const montantCents = Math.round(Number(montant.replace(",", ".")) * 100) || 0;
  const motifPropre = motif.trim();
  const formulaireValide =
    destinataire !== "" &&
    montantCents >= 1 &&
    montantCents <= 100000 &&
    motifPropre.length >= 1;

  // Crée la demande, une fois la passkey vérifiée.
  async function creerDemande(confirmationId: string) {
    const { data: id, error } = await creerClient().rpc(
      "creer_demande_argent",
      {
        id_confirmation: confirmationId,
        destinataire,
        montant: montantCents,
        motif_demande: motifPropre,
      },
    );
    if (error) throw new Error(error.message);
    setLienDemande(`${window.location.origin}/amis/demande?id=${id}`);
    setMontant("");
    setMotif("");
    recharger();
  }

  if (donnees === undefined && !erreur) return null;

  if (donnees === null) {
    return (
      <main>
        <h1>Mes amis</h1>
        <p>
          Connectez-vous pour voir vos amis.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      </main>
    );
  }

  const amis = donnees?.amis ?? [];
  const demandes = donnees?.demandes ?? [];
  const nomAmi = (id: string) =>
    amis.find((ami) => ami.id === id)?.prenom ?? "un ami";

  return (
    <main>
      <h1>Mes amis</h1>
      <p>
        Seuls vos amis checkés en personne peuvent vous envoyer des demandes
        d&apos;argent signées.
      </p>

      {erreur && <p role="alert">{erreur}</p>}

      {amis.length === 0 && <p>Vous n&apos;avez encore aucun ami checké.</p>}

      {amis.length > 0 && (
        <ul>
          {amis.map((ami) => (
            <li key={ami.id}>
              <strong>
                {ami.prenom} {ami.nom}
              </strong>
              , checké le{" "}
              {new Date(ami.dateCheck).toLocaleDateString("fr-CA", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </li>
          ))}
        </ul>
      )}

      <p>
        <Link href="/amis/check">Faire un Check avec un ami</Link>
      </p>

      {amis.length > 0 && (
        <section>
          <h2>Demander de l&apos;argent</h2>
          <p>
            Votre passkey signe la demande. Votre ami saura qu&apos;elle vient
            bien de vous, même si on lui envoie le lien sur Instagram ou
            Snapchat.
          </p>

          <label htmlFor="destinataire">Ami</label>
          <select
            id="destinataire"
            value={destinataire}
            onChange={(e) => setDestinataire(e.target.value)}
          >
            <option value="">Choisissez un ami</option>
            {amis.map((ami) => (
              <option key={ami.id} value={ami.id}>
                {ami.prenom} {ami.nom}
              </option>
            ))}
          </select>

          <label htmlFor="montant">Montant en dollars</label>
          <input
            id="montant"
            inputMode="decimal"
            placeholder="25,00"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
          />

          <label htmlFor="motif">Motif</label>
          <input
            id="motif"
            maxLength={100}
            placeholder="Pizza de vendredi"
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />

          <ConfirmationPasskey
            operation="demande-argent"
            details={{
              destinataire,
              montant_cents: montantCents,
              motif: motifPropre,
            }}
            disabled={!formulaireValide}
            onConfirmation={creerDemande}
          >
            Signer la demande
          </ConfirmationPasskey>

          {lienDemande && (
            <p>
              Demande signée. Envoyez ce lien à votre ami{" "}
              <a href={lienDemande}>{lienDemande}</a>{" "}
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(lienDemande)}
              >
                Copier le lien
              </button>
            </p>
          )}
        </section>
      )}

      {demandes.length > 0 && (
        <section>
          <h2>Mes demandes</h2>
          <ul>
            {demandes.map((demande) => (
              <li key={demande.id}>
                <Link href={`/amis/demande?id=${demande.id}`}>
                  {demande.auteurId === donnees?.clientId
                    ? `Envoyée à ${nomAmi(demande.destinataireId)}`
                    : `Reçue de ${nomAmi(demande.auteurId)}`}
                  , {formaterMontant(demande.montantCents)} pour «{" "}
                  {demande.motif} »
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
