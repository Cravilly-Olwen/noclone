"use client";

// Page d'une demande d'argent signée (T15).
//
// Pourquoi cette page ?
// Le client reçoit un lien de demande, par exemple sur Instagram ou Snapchat.
// En l'ouvrant ici, il sait si la demande vient vraiment de son ami.
// Une demande n'existe dans la base que si elle a été signée par la passkey d'un ami checké.
// Un lien inventé ou modifié par un pirate ne mène donc à rien, et la page met en garde.
//
// Déroulement
//   1. La page lit l'identifiant de la demande dans l'adresse (?id=...).
//   2. Elle lit la demande, puis le nom de l'auteur et du destinataire, et la date du Check.
//      Le RLS ne montre une demande qu'à son auteur et à son destinataire.
//   3. Le composant DemandeSignee affiche la demande vérifiée, ou l'avertissement.
//   4. Le destinataire peut payer la demande avec sa passkey (virement avec un délai court) ou la refuser.
//      Refuser reste sans passkey, pour qu'on puisse toujours se protéger vite.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { DemandeSignee, type Demande } from "@/components/amis/DemandeSignee";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Button } from "@/components/ui/Button";
import champ from "@/components/ui/Field.module.css";
import { creerClient } from "@/lib/supabase/client";

type Statut = "en_attente" | "payee" | "refusee";
type DemandeLue = Demande & { id: string; statut: Statut };
type Compte = { id: string; nom: string };

const libelleStatut: Record<Statut, string> = {
  en_attente: "En attente de paiement.",
  payee: "Payée. Le virement part après un délai de 6 heures.",
  refusee: "Refusée.",
};

const FORMAT_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lecture de la demande
// Renvoie "deconnecte" sans session, et null si la demande est introuvable
// ou n'est pas destinée au client connecté.
async function lireDemande(): Promise<DemandeLue | null | "deconnecte"> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return "deconnecte";

  const id = new URLSearchParams(window.location.search).get("id") ?? "";
  if (!FORMAT_UUID.test(id)) return null;

  const { data: demande } = await supabase
    .from("demandes_argent")
    .select(
      "auteur_id, destinataire_id, montant_cents, motif, date_creation, statut",
    )
    .eq("id", id)
    .maybeSingle();
  if (!demande) return null;

  // Fiches de l'auteur et du destinataire, lisibles grâce au RLS (soi-même et ses amis).
  const { data: fiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in("id", [demande.auteur_id, demande.destinataire_id]);
  const nom = (clientId: string) => {
    const fiche = fiches?.find((f) => f.id === clientId);
    return fiche ? `${fiche.prenom} ${fiche.nom}` : "un client";
  };

  // Date du Check avec l'autre personne de la demande.
  const envoyeeParMoi = demande.auteur_id === session.user.id;
  const { data: amitie } = await supabase
    .from("amis")
    .select("date_check")
    .eq("ami_id", envoyeeParMoi ? demande.destinataire_id : demande.auteur_id)
    .maybeSingle();

  return {
    id,
    statut: demande.statut,
    montantCents: demande.montant_cents,
    motif: demande.motif,
    dateCreation: demande.date_creation,
    auteur: nom(demande.auteur_id),
    destinataire: nom(demande.destinataire_id),
    envoyeeParMoi,
    dateCheck: amitie?.date_check ?? null,
  };
}

export default function PageDemande() {
  // undefined pendant le chargement.
  const [demande, setDemande] = useState<DemandeLue | null | "deconnecte">();
  const [comptes, setComptes] = useState<Compte[]>([]);
  const [compte, setCompte] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    lireDemande().then(setDemande);
    creerClient()
      .from("comptes")
      .select("id, nom")
      // L'argent d'un coffre sort seulement par une demande de retrait
      .neq("type", "coffre")
      .order("date_creation")
      .then(({ data }) => setComptes(data ?? []));
  }, []);

  // Payer ou refuser, puis relire la demande pour afficher son nouveau statut.
  // Payer demande la confirmation signée par la passkey, refuser non.
  async function repondre(
    fonction: "payer_demande" | "refuser_demande",
    confirmationId?: string,
  ) {
    if (!demande || demande === "deconnecte") return;
    setEnvoi(true);
    setErreur("");
    const { error } = await creerClient().rpc(
      fonction,
      fonction === "payer_demande"
        ? { id_confirmation: confirmationId, id_demande: demande.id, compte }
        : { id_demande: demande.id },
    );
    setEnvoi(false);
    if (error) return setErreur(error.message);
    setDemande(await lireDemande());
  }

  if (demande === undefined) return null;

  return (
    <main>
      <h1>Demande d&apos;argent</h1>

      {demande === "deconnecte" ? (
        <p>
          Connectez-vous pour vérifier cette demande, puis rouvrez le lien.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      ) : (
        <DemandeSignee demande={demande} />
      )}

      {demande && demande !== "deconnecte" && (
        <p>
          <strong>{libelleStatut[demande.statut]}</strong>
          {demande.statut === "payee" && !demande.envoyeeParMoi && (
            <>
              {" "}
              Vous pouvez encore l&apos;annuler depuis{" "}
              <Link href="/virements">vos virements</Link>.
            </>
          )}
        </p>
      )}

      {erreur && <p role="alert">{erreur}</p>}

      {demande &&
        demande !== "deconnecte" &&
        !demande.envoyeeParMoi &&
        demande.statut === "en_attente" && (
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="compte">Payer depuis le compte</label>
            <select
              id="compte"
              className={champ.input}
              value={compte}
              onChange={(e) => setCompte(e.target.value)}
            >
              <option value="">Choisissez un compte</option>
              {comptes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
            {/* La passkey signe la demande et le compte, comme payer_demande les vérifie */}
            <ConfirmationPasskey
              operation="payer-demande"
              details={{ demande: demande.id, compte }}
              disabled={compte === "" || envoi}
              onConfirmation={(confirmationId) =>
                repondre("payer_demande", confirmationId)
              }
            >
              Payer dans 6 heures
            </ConfirmationPasskey>
            <Button
              variant="secondary"
              disabled={envoi}
              onClick={() => repondre("refuser_demande")}
            >
              Refuser
            </Button>
          </form>
        )}

      <p>
        <Link href="/amis">Voir mes amis</Link>
      </p>
    </main>
  );
}
