"use client";

// Quittes, les dépenses partagées entre amis checkés (T21).
//
// Pourquoi Quittes ?
// Un fraudeur réclame une dette qui n'a jamais existé, en se faisant passer pour un ami.
// Ici, une dépense ne compte que si la personne qui doit la valide avec sa passkey.
//
// Déroulement
//   1. Le client inscrit une dépense qu'il a avancée pour un ami.
//   2. L'ami la valide avec sa passkey, qui signe la dépense et le montant, ou la refuse.
//   3. La page additionne les dépenses validées dans les deux sens et affiche la différence.
//   4. Celui qui doit paie la différence par un virement d'un jour, encore annulable.
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formaterJour, formaterMontant } from "@/components/banque/Operations";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import champ from "@/components/ui/Field.module.css";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Etat = "proposee" | "validee" | "refusee" | "en_reglement" | "reglee";
type Dette = {
  id: string;
  creancier_id: string;
  debiteur_id: string;
  montant_cents: number;
  motif: string;
  etat: Etat;
  date_creation: string;
};
type Ami = { id: string; prenom: string; nom: string };
type Compte = { id: string; nom: string };
type Donnees = {
  clientId: string;
  amis: Ami[];
  comptes: Compte[];
  dettes: Dette[];
};

const badgeEtat = {
  proposee: <Badge tone="warning">Proposée</Badge>,
  validee: <Badge>Validée</Badge>,
  refusee: <Badge>Refusée</Badge>,
  en_reglement: <Badge tone="warning">En cours de règlement</Badge>,
  reglee: <Badge tone="success">Réglée</Badge>,
};

// Amis checkés, comptes du client et dépenses avec leur état
// Les virements échus sont d'abord exécutés, pour que les règlements soient à jour.
async function lireDonnees(): Promise<Donnees> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  await supabase.rpc("executer_virements_echus").throwOnError();

  const [amis, comptes, dettes] = await Promise.all([
    supabase.from("amis").select("ami_id").throwOnError(),
    // L'argent d'un coffre ne sort que par un retrait, il ne règle donc aucune dépense
    supabase
      .from("comptes")
      .select("id, nom")
      .neq("type", "coffre")
      .order("date_creation")
      .throwOnError(),
    supabase.rpc("mes_dettes").throwOnError(),
  ]);
  const fiches = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      amis.data.map((a) => a.ami_id),
    )
    .order("prenom")
    .throwOnError();

  return {
    clientId: session?.user.id ?? "",
    amis: fiches.data,
    comptes: comptes.data,
    dettes: dettes.data as Dette[],
  };
}

export default function PageQuittes() {
  const [donnees, setDonnees] = useState<Donnees>();
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);

  // Nouvelle dépense
  const [ami, setAmi] = useState("");
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  // Compte qui paie, le premier compte si le client n'a rien choisi
  const [compteChoisi, setCompteChoisi] = useState("");

  const recharger = useCallback(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  useEffect(recharger, [recharger]);

  // Pendant un règlement, on relit la page toutes les dix secondes jusqu'au départ du virement
  useEffect(() => {
    if (!donnees?.dettes.some((d) => d.etat === "en_reglement")) return;
    const minuterie = setTimeout(recharger, 10_000);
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
    recharger();
    if (error) {
      setErreur(error.message);
      return false;
    }
    setMessage(reussite);
    return true;
  }

  if (!donnees && !erreur) return null;

  const clientId = donnees?.clientId ?? "";
  const amis = donnees?.amis ?? [];
  const comptes = donnees?.comptes ?? [];
  const dettes = donnees?.dettes ?? [];
  const compte = compteChoisi || comptes[0]?.id || "";
  const prenom = (id: string) =>
    amis.find((a) => a.id === id)?.prenom ?? "Un ancien ami";
  const aValider = dettes.filter(
    (d) => d.etat === "proposee" && d.debiteur_id === clientId,
  );

  // Ce que le client doit à chaque ami, négatif si c'est l'ami qui doit
  const soldes = amis.map((a) => {
    const communes = dettes.filter((d) =>
      [d.creancier_id, d.debiteur_id].includes(a.id),
    );
    return {
      ami: a,
      duCents: communes
        .filter((d) => d.etat === "validee")
        .reduce(
          (total, d) =>
            total +
            (d.debiteur_id === clientId ? d.montant_cents : -d.montant_cents),
          0,
        ),
      enReglement: communes.some((d) => d.etat === "en_reglement"),
    };
  });
  // Un seul bouton est rouge, le premier paiement à faire ou sinon l'envoi d'une dépense
  const aPayer = soldes.find((s) => s.duCents > 0)?.ami.id;

  const montantCents = Math.round(Number(montant.replace(",", ".")) * 100) || 0;
  const formulaireValide =
    ami !== "" &&
    montantCents >= 1 &&
    montantCents <= 100000 &&
    motif.trim() !== "";

  async function inscrire() {
    const inscrite = await agir(
      () =>
        creerClient().rpc("inscrire_dette", {
          debiteur: ami,
          montant: montantCents,
          motif: motif.trim(),
        }),
      `Dépense envoyée à ${prenom(ami)} pour validation.`,
    );
    if (!inscrite) return;
    setMontant("");
    setMotif("");
  }

  async function payer(
    confirmationId: string,
    beneficiaire: string,
    cents: number,
  ) {
    await agir(
      () =>
        creerClient().rpc("regler_quittes", {
          id_confirmation: confirmationId,
          ami: beneficiaire,
          compte,
        }),
      `Règlement de ${formaterMontant(cents)} demandé. Il part dans 1 jour, et vous pouvez encore l'annuler.`,
    );
  }

  return (
    <main>
      <h1>Quittes</h1>
      <p>
        Notez ce que vous avancez à vos amis checkés. Chacun valide ce
        qu&apos;il doit, et vous ne réglez que la différence.
      </p>

      {erreur && <p role="alert">{erreur}</p>}
      <p role="status">{message}</p>

      <section aria-labelledby="titre-soldes">
        <h2 id="titre-soldes">Avec chaque ami</h2>
        {amis.length === 0 ? (
          <p>
            Vous n&apos;avez encore aucun ami checké.{" "}
            <Link href="/amis/check">Faire un Check</Link>
          </p>
        ) : (
          <>
            {aPayer && (
              <>
                <label htmlFor="compte">Payer depuis le compte</label>
                <select
                  id="compte"
                  value={compte}
                  onChange={(e) => setCompteChoisi(e.target.value)}
                >
                  {comptes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom}
                    </option>
                  ))}
                </select>
              </>
            )}
            <ul className={styles.liste}>
              {soldes.map(({ ami: a, duCents, enReglement }) => (
                <li key={a.id}>
                  <strong>
                    {a.prenom} {a.nom}
                  </strong>
                  {duCents > 0 && (
                    <p className={styles.solde}>
                      Vous devez {formaterMontant(duCents)} à {a.prenom}
                    </p>
                  )}
                  {duCents < 0 && (
                    <p className={styles.solde}>
                      {a.prenom} vous doit {formaterMontant(-duCents)}
                    </p>
                  )}
                  {duCents === 0 && !enReglement && (
                    <p className={styles.solde}>Vous êtes quittes</p>
                  )}
                  {enReglement && (
                    <p>
                      Un règlement est en cours.{" "}
                      <Link href="/virements">Voir mes virements</Link>
                    </p>
                  )}
                  {duCents > 0 && (
                    // La passkey signe exactement le virement que crée la fonction SQL
                    <ConfirmationPasskey
                      operation="envoyer-virement"
                      details={{
                        compte,
                        beneficiaire: a.id,
                        montant_cents: duCents,
                        motif: "Quittes",
                        delai_jours: 1,
                      }}
                      variant={a.id === aPayer ? "primary" : "secondary"}
                      disabled={compte === "" || envoi}
                      onConfirmation={(confirmationId) =>
                        payer(confirmationId, a.id, duCents)
                      }
                    >
                      Payer maintenant
                    </ConfirmationPasskey>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {aValider.length > 0 && (
        <section aria-labelledby="titre-a-valider">
          <h2 id="titre-a-valider">À valider</h2>
          <p>
            Validez seulement une dépense que vous reconnaissez. Refuser ne
            demande pas la passkey.
          </p>
          <ul className={styles.liste}>
            {aValider.map((d) => (
              <li key={d.id}>
                <p>
                  <strong>{prenom(d.creancier_id)}</strong> dit que vous lui
                  devez {formaterMontant(d.montant_cents)} pour «&nbsp;{d.motif}
                  &nbsp;»
                </p>
                <div className={styles.boutons}>
                  <ConfirmationPasskey
                    operation="valider-dette"
                    details={{ dette: d.id, montant_cents: d.montant_cents }}
                    variant="secondary"
                    disabled={envoi}
                    onConfirmation={async (confirmationId) => {
                      await agir(
                        () =>
                          creerClient().rpc("valider_dette", {
                            id_confirmation: confirmationId,
                            id_dette: d.id,
                          }),
                        "Dépense validée.",
                      );
                    }}
                  >
                    Valider avec ma passkey
                  </ConfirmationPasskey>
                  <Button
                    variant="secondary"
                    disabled={envoi}
                    onClick={() =>
                      agir(
                        () =>
                          creerClient().rpc("refuser_dette", {
                            id_dette: d.id,
                          }),
                        "Dépense refusée.",
                      )
                    }
                  >
                    Refuser
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {amis.length > 0 && (
        <section aria-labelledby="titre-inscrire">
          <h2 id="titre-inscrire">Inscrire une dépense</h2>
          <p>
            Indiquez ce que votre ami vous doit. Rien ne compte tant qu&apos;il
            ne l&apos;a pas validé.
          </p>
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="ami">Ami qui vous doit</label>
            <select
              id="ami"
              className={champ.input}
              value={ami}
              onChange={(e) => setAmi(e.target.value)}
            >
              <option value="">Choisissez un ami</option>
              {amis.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.prenom} {a.nom}
                </option>
              ))}
            </select>
            <Field
              label="Montant en dollars"
              hint="De 0,01 $ à 1 000 $"
              inputMode="decimal"
              placeholder="12,50"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
            />
            <Field
              label="Motif"
              maxLength={100}
              placeholder="Pizza de vendredi"
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
            />
            <Button
              variant={aPayer ? "secondary" : "primary"}
              disabled={!formulaireValide || envoi}
              onClick={inscrire}
            >
              Envoyer pour validation
            </Button>
          </form>
        </section>
      )}

      {dettes.length > 0 && (
        <section aria-labelledby="titre-historique">
          <h2 id="titre-historique">Historique</h2>
          <ul className={styles.liste}>
            {dettes.map((d) => (
              <li key={d.id}>
                <div className={styles.tete}>
                  <strong>{d.motif}</strong>
                  {badgeEtat[d.etat]}
                </div>
                <p>
                  {d.creancier_id === clientId
                    ? `Vous avez avancé ${formaterMontant(d.montant_cents)} à ${prenom(d.debiteur_id)}`
                    : `${prenom(d.creancier_id)} vous a avancé ${formaterMontant(d.montant_cents)}`}
                </p>
                <p className={styles.note}>
                  Inscrite le {formaterJour(d.date_creation)}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
