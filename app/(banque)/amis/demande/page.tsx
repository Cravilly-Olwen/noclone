"use client";

// Page d'une demande d'argent signée (T15).
// L'ami ouvre le lien reçu, par exemple sur Instagram ou Snapchat.
// La demande n'existe que si elle a été signée par la passkey de son auteur, un ami checké.
// Un lien inventé ou modifié par un pirate ne mène donc à rien, et la page met en garde.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { creerClient } from "@/lib/supabase/client";

type Demande = {
  montantCents: number;
  motif: string;
  dateCreation: string;
  auteur: string;
  destinataire: string;
  envoyeeParMoi: boolean;
  dateCheck: string | null;
};

// Montant en dollars canadiens, par exemple 25,00 $.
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

// Demande d'argent dont l'identifiant est dans l'adresse.
// Renvoie null sans session, et « introuvable » si la demande n'existe pas
// ou n'est pas destinée au client connecté (le RLS la cache alors).
async function lireDemande(): Promise<Demande | null | "introuvable"> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const id = new URLSearchParams(window.location.search).get("id") ?? "";
  const formatUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!formatUuid.test(id)) return "introuvable";

  const { data: demande } = await supabase
    .from("demandes_argent")
    .select("auteur_id, destinataire_id, montant_cents, motif, date_creation")
    .eq("id", id)
    .maybeSingle();
  if (!demande) return "introuvable";

  // Fiches de l'auteur et du destinataire, lisibles grâce au RLS (soi-même et ses amis).
  const { data: fiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in("id", [demande.auteur_id, demande.destinataire_id]);
  const nom = (clientId: string) => {
    const fiche = fiches?.find((f) => f.id === clientId);
    return fiche ? `${fiche.prenom} ${fiche.nom}` : "un client";
  };

  // Date du Check entre les deux, du point de vue du client connecté.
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
  const [demande, setDemande] = useState<Demande | null | "introuvable">();

  useEffect(() => {
    lireDemande().then(setDemande);
  }, []);

  if (demande === undefined) return null;

  if (demande === null) {
    return (
      <main>
        <h1>Demande d&apos;argent</h1>
        <p>
          Connectez-vous pour vérifier cette demande, puis rouvrez le lien.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      </main>
    );
  }

  if (demande === "introuvable") {
    return (
      <main>
        <h1>Demande d&apos;argent</h1>
        <div role="alert">
          <h2>Attention, demande non vérifiée</h2>
          <p>
            Cette demande n&apos;existe pas, ou elle ne vous est pas destinée.
            Elle n&apos;a pas été signée par la passkey d&apos;un de vos amis
            checkés.
          </p>
          <p>
            Si vous l&apos;avez reçue sur Instagram, Snapchat ou par message,{" "}
            <strong>n&apos;envoyez pas d&apos;argent</strong>. Le compte de
            votre ami est peut-être piraté. Contactez-le autrement, par exemple
            en l&apos;appelant.
          </p>
        </div>
        <p>
          <Link href="/amis">Voir mes amis</Link>
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Demande d&apos;argent</h1>

      {demande.envoyeeParMoi ? (
        <p>
          Vous demandez <strong>{formaterMontant(demande.montantCents)}</strong>{" "}
          à {demande.destinataire} pour « {demande.motif} ».
        </p>
      ) : (
        <p>
          {demande.auteur} vous demande{" "}
          <strong>{formaterMontant(demande.montantCents)}</strong> pour «{" "}
          {demande.motif} ».
        </p>
      )}

      <div role="status">
        <h2>Demande vérifiée</h2>
        <p>
          Signée le {formaterDate(demande.dateCreation)} avec la passkey de{" "}
          {demande.auteur}
          {demande.dateCheck &&
            `, ami checké en personne le ${formaterDate(demande.dateCheck)}`}
          . Le montant et le motif ne peuvent pas avoir été modifiés.
        </p>
      </div>

      <p>
        <Link href="/amis">Voir mes amis</Link>
      </p>
    </main>
  );
}
