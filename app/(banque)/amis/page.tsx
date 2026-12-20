"use client";

// Page des amis checkés et des demandes d'argent signées (T15).
//
// Pourquoi des demandes signées ?
// Un pirate qui vole un compte Instagram ou Snapchat écrit aux amis pour leur demander de l'argent.
// Ici, une demande est signée par la passkey de son auteur, et seulement entre amis checkés.
// Le lien envoyé à l'ami ouvre la page /amis/demande, qui prouve que la demande est authentique.
//
// Déroulement
//   1. La page affiche les amis checkés et les demandes envoyées ou reçues.
//   2. Le client choisit un ami, un montant et un motif, puis signe avec sa passkey.
//      Le montant et le motif font partie de la signature, ils ne peuvent pas être changés après.
//      Il choisit aussi le compte qui recevra l'argent. Ce choix reste privé, l'ami ne le voit pas.
//   3. La fonction SQL creer_demande_argent vérifie la signature et crée la demande.
//   4. La page affiche le lien à envoyer à l'ami.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Badge } from "@/components/ui/Badge";
import { creerClient } from "@/lib/supabase/client";

type Ami = { id: string; prenom: string; nom: string; date_check: string };
type Demande = {
  id: string;
  auteur_id: string;
  destinataire_id: string;
  montant_cents: number;
  motif: string;
  statut: "en_attente" | "payee" | "refusee";
};

const badgeStatut = {
  en_attente: <Badge tone="warning">En attente</Badge>,
  payee: <Badge tone="success">Payée</Badge>,
  refusee: <Badge>Refusée</Badge>,
};

type Compte = { id: string; nom: string };
type Donnees = {
  clientId: string;
  amis: Ami[];
  demandes: Demande[];
  comptes: Compte[];
};

// Mise en forme du montant (25,00 $) et des dates (6 décembre 2026).

function formaterMontant(cents: number): string {
  return (cents / 100).toLocaleString("fr-CA", {
    style: "currency",
    currency: "CAD",
  });
}

function formaterDate(date: string): string {
  return new Date(date).toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Lecture des données
// Amis checkés, avec leur prénom et leur nom, et demandes du client connecté.
// Le RLS ne renvoie que ses propres amis, leur fiche et ses propres demandes.
// Renvoie null sans session.
async function lireDonnees(): Promise<Donnees | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const [amis, demandes, comptes] = await Promise.all([
    supabase
      .from("amis")
      .select("ami_id, date_check")
      .order("date_check", { ascending: false }),
    supabase
      .from("demandes_argent")
      .select("id, auteur_id, destinataire_id, montant_cents, motif, statut")
      .order("date_creation", { ascending: false }),
    supabase.from("comptes").select("id, nom").order("date_creation"),
  ]);
  if (comptes.error) throw new Error(comptes.error.message);
  if (amis.error) throw new Error(amis.error.message);
  if (demandes.error) throw new Error(demandes.error.message);

  const fiches = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      amis.data.map((ligne) => ligne.ami_id),
    );
  if (fiches.error) throw new Error(fiches.error.message);

  return {
    clientId: session.user.id,
    comptes: comptes.data,
    amis: amis.data.map((ligne) => {
      const fiche = fiches.data.find((f) => f.id === ligne.ami_id);
      return {
        id: ligne.ami_id,
        prenom: fiche?.prenom ?? "",
        nom: fiche?.nom ?? "",
        date_check: ligne.date_check,
      };
    }),
    demandes: demandes.data,
  };
}

export default function PageAmis() {
  // undefined pendant le chargement, null sans session.
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [erreur, setErreur] = useState("");
  // Change après chaque demande, pour relire la liste.
  const [version, setVersion] = useState(0);

  const [destinataire, setDestinataire] = useState("");
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  // Compte qui recevra l'argent. Vide : le premier compte (chèques).
  const [compteCible, setCompteCible] = useState("");
  const [lienDemande, setLienDemande] = useState("");

  useEffect(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, [version]);

  // Formulaire de demande
  // Montant saisi en dollars (25,50), converti en cents. Entre 0,01 $ et 1 000 $.
  const montantCents = Math.round(Number(montant.replace(",", ".")) * 100) || 0;
  const motifPropre = motif.trim();
  const formulaireValide =
    destinataire !== "" &&
    montantCents >= 1 &&
    montantCents <= 100000 &&
    motifPropre !== "";

  // Création de la demande, une fois la passkey vérifiée.
  async function creerDemande(confirmationId: string) {
    const { data: id, error } = await creerClient().rpc(
      "creer_demande_argent_vers",
      {
        id_confirmation: confirmationId,
        destinataire,
        montant: montantCents,
        motif_demande: motifPropre,
        compte: compteCible || donnees?.comptes[0]?.id,
      },
    );
    if (error) throw new Error(error.message);
    setLienDemande(`${window.location.origin}/amis/demande?id=${id}`);
    setMontant("");
    setMotif("");
    setVersion((v) => v + 1);
  }

  // Affichage
  // Sans session, un lien de connexion. Sinon, les amis, le formulaire et les demandes.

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
  const prenomAmi = (id: string) =>
    amis.find((ami) => ami.id === id)?.prenom ?? "un ami";

  return (
    <main>
      <h1>Mes amis</h1>
      <p>Seuls vos amis checkés peuvent vous demander de l&apos;argent.</p>

      {erreur && <p role="alert">{erreur}</p>}

      {amis.length === 0 ? (
        <p>Vous n&apos;avez encore aucun ami checké.</p>
      ) : (
        <ul>
          {amis.map((ami) => (
            <li key={ami.id}>
              <strong>
                {ami.prenom} {ami.nom}
              </strong>
              , checké le {formaterDate(ami.date_check)}
            </li>
          ))}
        </ul>
      )}

      <p>
        <Link href="/amis/check">Faire un Check</Link>
      </p>

      <p>
        <Link href="/quittes">Partager une dépense avec Quittes</Link>
      </p>

      {amis.length > 0 && (
        <section>
          <h2>Demander de l&apos;argent</h2>
          <p>
            Votre passkey signe la demande. Votre ami saura qu&apos;elle vient
            de vous.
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

          <label htmlFor="montant">Montant ($)</label>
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

          <label htmlFor="compte-cible">Recevoir l&apos;argent sur</label>
          <select
            id="compte-cible"
            value={compteCible || donnees?.comptes[0]?.id || ""}
            onChange={(e) => setCompteCible(e.target.value)}
          >
            {donnees?.comptes.map((compte) => (
              <option key={compte.id} value={compte.id}>
                {compte.nom}
              </option>
            ))}
          </select>
          <p>Votre ami ne voit pas sur quel compte l&apos;argent arrive.</p>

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
              Demande signée. Envoyez ce lien à votre ami.{" "}
              <a href={lienDemande}>{lienDemande}</a>{" "}
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(lienDemande)}
              >
                Copier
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
                  {demande.auteur_id === donnees?.clientId
                    ? `Envoyée à ${prenomAmi(demande.destinataire_id)}`
                    : `Reçue de ${prenomAmi(demande.auteur_id)}`}
                  , {formaterMontant(demande.montant_cents)} pour &quot;
                  {demande.motif}&quot;
                </Link>
                {badgeStatut[demande.statut]}
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
