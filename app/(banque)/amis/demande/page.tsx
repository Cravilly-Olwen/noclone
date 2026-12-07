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
//   1. La page lit l'identifiant de la demande dans l'adresse (?id=…).
//   2. Elle lit la demande, puis le nom de l'auteur et du destinataire, et la date du Check.
//      Le RLS ne montre une demande qu'à son auteur et à son destinataire.
//   3. Le composant DemandeSignee affiche la demande vérifiée, ou l'avertissement.
//
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { DemandeSignee, type Demande } from "@/components/amis/DemandeSignee";
import { creerClient } from "@/lib/supabase/client";

const FORMAT_UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Lecture de la demande
// Renvoie « deconnecte » sans session, et null si la demande est introuvable
// ou n'est pas destinée au client connecté.
async function lireDemande(): Promise<Demande | null | "deconnecte"> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return "deconnecte";

  const id = new URLSearchParams(window.location.search).get("id") ?? "";
  if (!FORMAT_UUID.test(id)) return null;

  const { data: demande } = await supabase
    .from("demandes_argent")
    .select("auteur_id, destinataire_id, montant_cents, motif, date_creation")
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
  const [demande, setDemande] = useState<Demande | null | "deconnecte">();

  useEffect(() => {
    lireDemande().then(setDemande);
  }, []);

  if (demande === undefined) return null;

  return (
    <main>
      <h1>Demande d’argent</h1>

      {demande === "deconnecte" ? (
        <p>
          Connectez-vous pour vérifier cette demande, puis rouvrez le lien.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      ) : (
        <DemandeSignee demande={demande} />
      )}

      <p>
        <Link href="/amis">Voir mes amis</Link>
      </p>
    </main>
  );
}
