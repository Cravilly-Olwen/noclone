// Affichage d'une demande d'argent, vérifiée ou non.
//
// Pourquoi ce composant ?
// Le client doit voir tout de suite si une demande vient vraiment de son ami.
// Une demande vérifiée a été signée par la passkey d'un ami checké, avec son montant et son motif.
// Sinon, le composant affiche un avertissement clair, pour que le client n'envoie pas d'argent.
//
// Paramètres
//   demande   la demande lue dans la base, ou null si elle est introuvable (lien inventé ou modifié)

export type Demande = {
  montantCents: number;
  motif: string;
  dateCreation: string;
  auteur: string;
  destinataire: string;
  envoyeeParMoi: boolean;
  dateCheck: string | null;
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

export function DemandeSignee({ demande }: { demande: Demande | null }) {
  // Demande introuvable, avertissement.
  if (!demande) {
    return (
      <div role="alert">
        <h2>Attention, demande non vérifiée</h2>
        <p>
          Cette demande n&apos;a pas été signée par un de vos amis checkés.
          <strong> N&apos;envoyez pas d&apos;argent.</strong>
        </p>
        <p>
          Le compte de votre ami est peut-être piraté. Appelez-le pour vérifier.
        </p>
      </div>
    );
  }

  // Demande vérifiée, avec sa signature.
  const montant = formaterMontant(demande.montantCents);
  return (
    <>
      <p>
        {demande.envoyeeParMoi ? (
          <>
            Vous demandez <strong>{montant}</strong> à {demande.destinataire}{" "}
            pour &quot;{demande.motif}&quot;.
          </>
        ) : (
          <>
            {demande.auteur} vous demande <strong>{montant}</strong> pour &quot;
            {demande.motif}&quot;.
          </>
        )}
      </p>
      <div role="status">
        <h2>Demande vérifiée</h2>
        <p>
          Signée le {formaterDate(demande.dateCreation)} avec la passkey de{" "}
          {demande.auteur}
          {demande.dateCheck &&
            `, ami checké en personne le ${formaterDate(demande.dateCheck)}`}
          . Le montant et le motif n&apos;ont pas été modifiés.
        </p>
      </div>
    </>
  );
}
