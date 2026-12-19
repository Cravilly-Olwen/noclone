"use client";

// Page des virements avec délai de sécurité.
// Un virement part seulement vers un ami checké, et après un délai affiché en compte à rebours.
// Pendant ce délai, le client peut l'annuler, par exemple une fois l'appel du faux conseiller terminé.
// " use client ", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useCallback, useEffect, useState, type SubmitEvent } from "react";
import { formaterJour, nomDansPhrase } from "@/components/banque/Operations";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Timer } from "@/components/ui/Timer";
import champ from "@/components/ui/Field.module.css";
import { creerClient } from "@/lib/supabase/client";

type Compte = {
  id: string;
  nom: string;
  type: string;
  disponibleCents: number;
};
type Ami = { id: string; nom: string };
type Virement = {
  id: string;
  compteId: string;
  beneficiaireId: string;
  montantCents: number;
  motif: string;
  statut: "en_attente" | "execute" | "annule";
  approbation: "en_attente" | "approuve" | "refuse" | null;
  dateExecution: string;
};
type Transfert = {
  id: number;
  compteId: string;
  libelle: string;
  montantCents: number;
  date: string;
};
type Donnees = {
  comptes: Compte[];
  amis: Ami[];
  virements: Virement[];
  transferts: Transfert[];
  entrants: Entrant[];
};
// Virement d'un ami vers le client connecté, pas encore exécuté.
type Entrant = {
  id: string;
  auteur: string;
  montant_cents: number;
  motif: string;
  date_execution: string;
};

// Montant en dollars canadiens, par exemple 25,00 $.
function formaterMontant(cents: number): string {
  return (cents / 100).toLocaleString("fr-CA", {
    style: "currency",
    currency: "CAD",
  });
}

// Comptes, amis checkés et virements du client connecté, ou null sans session.
// Les virements dont le délai est écoulé sont d'abord exécutés.
async function lireDonnees(): Promise<Donnees | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { error: erreurExecution } = await supabase.rpc(
    "executer_virements_echus",
  );
  if (erreurExecution) throw new Error(erreurExecution.message);

  const [comptes, operations, virements, amis, entrants] = await Promise.all([
    supabase
      .from("comptes")
      .select("id, nom, type")
      .order("date_creation")
      .throwOnError(),
    supabase
      .from("operations")
      .select(
        "id, compte_id, montant_cents, libelle, categorie, date_operation",
      )
      .throwOnError(),
    supabase
      .from("virements")
      .select(
        "id, compte_id, beneficiaire_id, montant_cents, motif, statut, approbation, date_execution",
      )
      .order("date_creation", { ascending: false })
      .throwOnError(),
    supabase.from("amis").select("ami_id").throwOnError(),
    supabase.rpc("virements_entrants").throwOnError(),
  ]);

  // Prénom et nom des amis, lisibles grâce au RLS une fois le Check fait.
  const { data: fiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      amis.data.map((a) => a.ami_id),
    )
    .order("prenom")
    .throwOnError();

  // Disponible = solde moins les virements en attente, comme dans creer_virement().
  const disponible = (compteId: string) =>
    operations.data
      .filter((o) => o.compte_id === compteId)
      .reduce((total, o) => total + o.montant_cents, 0) -
    virements.data
      .filter((v) => v.compte_id === compteId && v.statut === "en_attente")
      .reduce((total, v) => total + v.montant_cents, 0);

  return {
    comptes: comptes.data.map((c) => ({
      id: c.id,
      nom: c.nom,
      type: c.type,
      disponibleCents: disponible(c.id),
    })),
    amis: fiches.map((f) => ({ id: f.id, nom: `${f.prenom} ${f.nom}` })),
    // Seulement la sortie de chaque transfert, car l'entrée sur l'autre compte ferait doublon.
    entrants: entrants.data as Entrant[],
    transferts: operations.data
      .filter((o) => o.categorie === "Transfert" && o.montant_cents < 0)
      .map((o) => ({
        id: o.id,
        compteId: o.compte_id,
        libelle: o.libelle,
        montantCents: -o.montant_cents,
        date: o.date_operation,
      })),
    virements: virements.data.map((v) => ({
      id: v.id,
      compteId: v.compte_id,
      beneficiaireId: v.beneficiaire_id,
      montantCents: v.montant_cents,
      motif: v.motif,
      statut: v.statut,
      approbation: v.approbation,
      dateExecution: v.date_execution,
    })),
  };
}

// Délais proposés, en jours. Le SQL refuse tout délai hors de 1 à 30 jours.
const delais = [1, 3, 7];

const libelleStatut = {
  execute: <Badge tone="success">Envoyé</Badge>,
  annule: <Badge>Annulé</Badge>,
  refuse: <Badge tone="danger">Refusé par votre ange gardien</Badge>,
  transfert: <Badge>Transfert</Badge>,
};

export default function PageVirements() {
  // undefined pendant le chargement, null sans session.
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [erreur, setErreur] = useState("");

  // Formulaire de virement.
  const [compte, setCompte] = useState("");
  // Identifiant de l'ami choisi.
  const [beneficiaire, setBeneficiaire] = useState("");
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [delai, setDelai] = useState(1);
  const [envoi, setEnvoi] = useState(false);

  // Formulaire de transfert entre ses propres comptes.
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [montantTransfert, setMontantTransfert] = useState("");

  const recharger = useCallback(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  useEffect(recharger, [recharger]);

  // Si l'horloge de l'appareil avance, un virement échu peut ne pas être encore parti
  // On recharge alors toutes les cinq secondes jusqu'à son passage dans l'historique
  useEffect(() => {
    const echu = (date: string) => new Date(date).getTime() <= Date.now();
    const enRetard =
      donnees?.virements.some(
        (v) => v.statut === "en_attente" && echu(v.dateExecution),
      ) || donnees?.entrants.some((v) => echu(v.date_execution));
    if (!enRetard) return;
    const minuterie = setTimeout(recharger, 5000);
    return () => clearTimeout(minuterie);
  }, [donnees, recharger]);

  // Montant saisi en dollars, converti en cents. 0 si la saisie est invalide.
  const enCents = (saisie: string) =>
    Math.round(Number(saisie.replace(",", ".")) * 100) || 0;
  const montantCents = enCents(montant);
  const formulaireValide =
    compte !== "" && beneficiaire !== "" && montantCents >= 1;
  const transfertCents = enCents(montantTransfert);
  const transfertValide =
    source !== "" &&
    destination !== "" &&
    source !== destination &&
    transfertCents >= 1;

  // La passkey signe exactement ces détails, et la fonction SQL vérifie les mêmes
  const detailsVirement = {
    compte,
    beneficiaire,
    montant_cents: montantCents,
    motif: motif.trim(),
    delai_jours: delai,
  };

  async function creerVirement(confirmationId: string) {
    setEnvoi(true);
    setErreur("");
    const { error } = await creerClient().rpc("creer_virement", {
      id_confirmation: confirmationId,
      compte: detailsVirement.compte,
      beneficiaire_virement: detailsVirement.beneficiaire,
      montant: detailsVirement.montant_cents,
      motif_virement: detailsVirement.motif,
      delai_jours: detailsVirement.delai_jours,
    });
    setEnvoi(false);
    if (error) return setErreur(error.message);
    setBeneficiaire("");
    setMontant("");
    setMotif("");
    recharger();
  }

  async function transferer(e: SubmitEvent) {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    const { error } = await creerClient().rpc("transferer_entre_comptes", {
      compte_source: source,
      compte_destination: destination,
      montant: transfertCents,
    });
    setEnvoi(false);
    if (error) return setErreur(error.message);
    setMontantTransfert("");
    recharger();
  }

  async function annulerVirement(id: string) {
    const { error } = await creerClient().rpc("annuler_virement", {
      id_virement: id,
    });
    if (error) setErreur(error.message);
    recharger();
  }

  if (donnees === undefined && !erreur) return null;

  if (donnees === null) {
    return (
      <main>
        <h1>Virements</h1>
        <p>
          Connectez-vous pour faire un virement.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      </main>
    );
  }

  const comptes = donnees?.comptes ?? [];
  // L'argent d'un coffre sort seulement par une demande de retrait, il n'est donc jamais une source
  const sources = comptes.filter((c) => c.type !== "coffre");
  const virements = donnees?.virements ?? [];
  const amis = donnees?.amis ?? [];
  // Un ami retiré depuis le virement n'a plus de fiche lisible.
  const nomAmi = (id: string) =>
    amis.find((ami) => ami.id === id)?.nom ?? "un ancien ami";
  const enAttente = virements.filter((v) => v.statut === "en_attente");
  // Virements terminés et transferts, du plus récent au plus ancien.
  const historique = [
    ...virements
      .filter((v) => v.statut !== "en_attente")
      .map((v) => ({
        cle: v.id,
        compteId: v.compteId,
        texte: `Virement à ${nomAmi(v.beneficiaireId)}`,
        montantCents: v.montantCents,
        date: v.dateExecution,
        statut:
          v.approbation === "refuse"
            ? ("refuse" as const)
            : (v.statut as "execute" | "annule"),
      })),
    ...(donnees?.transferts ?? []).map((t) => ({
      cle: `transfert-${t.id}`,
      compteId: t.compteId,
      texte: t.libelle,
      montantCents: t.montantCents,
      date: t.date,
      statut: "transfert" as const,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <main>
      <h1>Virements</h1>
      <p>
        Chaque virement part après le délai que vous choisissez, au moins 1
        jour. D&apos;ici là, vous pouvez l&apos;annuler : si quelqu&apos;un vous
        presse au téléphone, raccrochez d&apos;abord.
      </p>

      {erreur && <p role="alert">{erreur}</p>}

      {(donnees?.entrants ?? []).length > 0 && (
        <section>
          <h2>À recevoir</h2>
          <ul>
            {donnees?.entrants.map((v) => (
              <li key={v.id}>
                <strong>{v.auteur}</strong> vous envoie{" "}
                {formaterMontant(v.montant_cents)}
                {v.motif && ` pour "${v.motif}"`}
                <Badge tone="warning">En attente</Badge>
                <p>
                  Arrive dans{" "}
                  <Timer
                    end={new Date(v.date_execution).getTime()}
                    onEnd={recharger}
                  />
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {enAttente.length > 0 && (
        <section>
          <h2>En attente</h2>
          <ul>
            {enAttente.map((v) => (
              <li key={v.id}>
                <strong>{nomAmi(v.beneficiaireId)}</strong>,{" "}
                {formaterMontant(v.montantCents)}
                {v.motif && ` pour "${v.motif}"`}
                {v.approbation === "en_attente" ? (
                  <Badge tone="warning">Attend votre ange gardien</Badge>
                ) : (
                  <Badge tone="warning">En attente</Badge>
                )}
                {v.approbation === "approuve" && (
                  <Badge tone="success">Approuvé par votre ange gardien</Badge>
                )}
                <p>
                  {v.approbation === "en_attente"
                    ? "Partira après l'accord de votre ange gardien, au plus tôt dans "
                    : "Part dans "}
                  <Timer
                    end={new Date(v.dateExecution).getTime()}
                    onEnd={recharger}
                  />
                </p>
                <Button variant="danger" onClick={() => annulerVirement(v.id)}>
                  Annuler le virement
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Nouveau virement</h2>
        <form onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="compte">Depuis le compte</label>
          <select
            id="compte"
            className={champ.input}
            value={compte}
            onChange={(e) => setCompte(e.target.value)}
          >
            <option value="">Choisissez un compte</option>
            {sources.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}, {formaterMontant(c.disponibleCents)} disponibles
              </option>
            ))}
          </select>

          <label htmlFor="beneficiaire">Bénéficiaire</label>
          <select
            id="beneficiaire"
            className={champ.input}
            value={beneficiaire}
            onChange={(e) => setBeneficiaire(e.target.value)}
          >
            <option value="">Choisissez un ami</option>
            {amis.map((ami) => (
              <option key={ami.id} value={ami.id}>
                {ami.nom}
              </option>
            ))}
          </select>
          {amis.length === 0 && (
            <p>
              Vous ne pouvez envoyer de l&apos;argent qu&apos;à un ami checké.{" "}
              <Link href="/amis/check">Faire un Check avec un ami</Link>
            </p>
          )}
          <Field
            label="Montant en dollars"
            inputMode="decimal"
            placeholder="25,00"
            value={montant}
            onChange={(e) => setMontant(e.target.value)}
          />
          <Field
            label="Motif"
            hint="Facultatif"
            maxLength={140}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />

          <label htmlFor="delai">Envoyer dans</label>
          <select
            id="delai"
            className={champ.input}
            value={delai}
            onChange={(e) => setDelai(Number(e.target.value))}
          >
            {delais.map((jours) => (
              <option key={jours} value={jours}>
                {jours} {jours === 1 ? "jour" : "jours"}
              </option>
            ))}
          </select>

          <ConfirmationPasskey
            operation="envoyer-virement"
            details={detailsVirement}
            disabled={!formulaireValide || envoi}
            onConfirmation={creerVirement}
          >
            Envoyer dans {delai} {delai === 1 ? "jour" : "jours"}
          </ConfirmationPasskey>
        </form>
      </section>

      <section>
        <h2>Entre mes comptes</h2>
        <p>
          L&apos;argent reste chez vous : le transfert est immédiat, sans délai.
        </p>
        <form onSubmit={transferer}>
          <label htmlFor="source">Depuis</label>
          <select
            id="source"
            className={champ.input}
            value={source}
            onChange={(e) => setSource(e.target.value)}
          >
            <option value="">Choisissez un compte</option>
            {sources.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}, {formaterMontant(c.disponibleCents)} disponibles
              </option>
            ))}
          </select>

          <label htmlFor="destination">Vers</label>
          <select
            id="destination"
            className={champ.input}
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          >
            <option value="">Choisissez un compte</option>
            {comptes
              .filter((c) => c.id !== source)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
          </select>

          <Field
            label="Montant en dollars"
            inputMode="decimal"
            placeholder="25,00"
            value={montantTransfert}
            onChange={(e) => setMontantTransfert(e.target.value)}
          />

          {/* On garde un seul bouton rouge par écran, le transfert a un contour */}
          <Button
            type="submit"
            variant="secondary"
            disabled={!transfertValide || envoi}
          >
            Transférer
          </Button>
        </form>
      </section>

      {historique.length > 0 && (
        <section>
          <h2>Historique</h2>
          <ul>
            {historique.map((ligne) => (
              <li key={ligne.cle}>
                {ligne.texte}, {formaterMontant(ligne.montantCents)}{" "}
                {libelleStatut[ligne.statut]}
                <p>
                  {formaterJour(ligne.date)},{" "}
                  {comptes.find((c) => c.id === ligne.compteId)?.nom}
                </p>
              </li>
            ))}
          </ul>
          {comptes.map((c) => (
            <p key={c.id}>
              <Link href={`/comptes/${c.id}`}>
                Voir l&apos;historique du {nomDansPhrase(c)}
              </Link>
            </p>
          ))}
        </section>
      )}
    </main>
  );
}
