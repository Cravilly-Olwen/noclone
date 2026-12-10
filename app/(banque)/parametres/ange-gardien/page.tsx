"use client";

// Page de l'ange gardien (bonus).
//
// Un ami checké, l'ange gardien, doit donner son accord avant qu'un virement au-dessus
// du seuil ne parte. Un fraudeur au téléphone doit alors convaincre deux personnes.
//
// Fonctions SQL utilisées
//   choisir_ange_gardien   après une confirmation par passkey (opération "choisir-ange-gardien")
//   retirer_ange_gardien   effectif dans 3 jours (3 minutes en démo), sans passkey
//   virements_a_approuver  virements de vos proches qui attendent votre accord
//   approuver_virement     après une confirmation par passkey (opération "approuver-virement")
//   refuser_virement       sans passkey : refuser est toujours le choix prudent
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Timer } from "@/components/ui/Timer";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Ami = { id: string; prenom: string; nom: string };
type Protection = {
  ange_id: string;
  seuil_cents: number;
  date_retrait: string | null;
};
type AApprouver = {
  id: string;
  auteur: string;
  beneficiaire: string;
  montant_cents: number;
  motif: string;
};
// active : protection en place (pas de retrait demandé, ou retrait pas encore effectif).
// Calculé à la lecture, car l'heure ne peut pas être lue pendant l'affichage.
type Donnees = {
  amis: Ami[];
  protection: Protection | null;
  active: boolean;
  aApprouver: AApprouver[];
};

function formaterMontant(cents: number): string {
  return (cents / 100).toLocaleString("fr-CA", {
    style: "currency",
    currency: "CAD",
  });
}

// Ange gardien du client connecté, et ses amis checkés (les anges possibles).
async function lireDonnees(): Promise<Donnees> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  // Les virements échus ou sans réponse depuis 7 jours sont traités d'abord.
  await supabase.rpc("executer_virements_echus").throwOnError();
  const [protection, amis, aApprouver] = await Promise.all([
    supabase
      .from("anges_gardiens")
      .select("ange_id, seuil_cents, date_retrait")
      .eq("client_id", session!.user.id)
      .maybeSingle()
      .throwOnError(),
    supabase.from("amis").select("ami_id").throwOnError(),
    supabase.rpc("virements_a_approuver").throwOnError(),
  ]);
  const { data: fiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      amis.data.map((ligne) => ligne.ami_id),
    )
    .throwOnError();
  const p = protection.data;
  const active =
    p !== null &&
    (p.date_retrait === null ||
      new Date(p.date_retrait).getTime() > Date.now());
  return {
    amis: fiches,
    protection: p,
    active,
    aApprouver: aApprouver.data as AApprouver[],
  };
}

export default function PageAngeGardien() {
  // undefined pendant le chargement.
  const [donnees, setDonnees] = useState<Donnees>();
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [ange, setAnge] = useState("");
  const [seuil, setSeuil] = useState("500");

  function recharger() {
    lireDonnees()
      .then((d) => {
        setDonnees(d);
        if (d.protection) {
          setAnge(d.protection.ange_id);
          setSeuil(String(d.protection.seuil_cents / 100));
        }
      })
      .catch((e: Error) => setErreur(e.message));
  }

  useEffect(recharger, []);

  // Seuil saisi en dollars (500 ou 500,50), converti en cents.
  const seuilCents = Math.round(Number(seuil.replace(",", ".")) * 100) || 0;

  // Appelée par ConfirmationPasskey une fois la passkey vérifiée.
  async function choisir(confirmationId: string) {
    const { error } = await creerClient().rpc("choisir_ange_gardien", {
      id_confirmation: confirmationId,
      ange,
      seuil: seuilCents,
    });
    if (error) throw new Error(error.message);
    setMessage("Votre ange gardien est enregistré.");
    recharger();
  }

  async function retirer() {
    setErreur("");
    const { error } = await creerClient().rpc("retirer_ange_gardien");
    if (error) return setErreur(error.message);
    setMessage("La protection sera retirée dans 3 jours.");
    recharger();
  }

  async function approuver(id: string, confirmationId: string) {
    const { error } = await creerClient().rpc("approuver_virement", {
      id_virement: id,
      id_confirmation: confirmationId,
    });
    if (error) throw new Error(error.message);
    setMessage("Virement approuvé. Il partira à la fin de son délai.");
    recharger();
  }

  async function refuser(id: string) {
    setErreur("");
    const { error } = await creerClient().rpc("refuser_virement", {
      id_virement: id,
    });
    if (error) return setErreur(error.message);
    setMessage("Virement refusé. Il est annulé.");
    recharger();
  }

  if (donnees === undefined && !erreur) return null;

  const amis = donnees?.amis ?? [];
  const protection = donnees?.protection ?? null;
  const retrait = protection?.date_retrait
    ? new Date(protection.date_retrait).getTime()
    : null;
  const active = donnees?.active ?? false;
  const nomAnge = (id: string) => {
    const ami = amis.find((a) => a.id === id);
    return ami ? `${ami.prenom} ${ami.nom}` : "un ami";
  };

  return (
    <main>
      <h1>Ange gardien</h1>
      <p>
        Un proche de confiance donne son accord avant qu&apos;un gros virement
        ne parte. Si quelqu&apos;un vous presse au téléphone, il devra aussi
        convaincre votre ange gardien.
      </p>

      {erreur && <p role="alert">{erreur}</p>}
      <p role="status">{message}</p>

      {(donnees?.aApprouver.length ?? 0) > 0 && (
        <section>
          <h2>Virements à approuver</h2>
          <p>
            Vous êtes l&apos;ange gardien de ces proches. En cas de doute,
            appelez-les vous-même avant de répondre.
          </p>
          <ul>
            {donnees?.aApprouver.map((v) => (
              <li key={v.id}>
                <strong>{v.auteur}</strong> veut envoyer{" "}
                <strong>{formaterMontant(v.montant_cents)}</strong> à{" "}
                {v.beneficiaire}
                {v.motif && <> pour &quot;{v.motif}&quot;</>}.
                <div className={styles.actions}>
                  <ConfirmationPasskey
                    operation="approuver-virement"
                    onConfirmation={(confirmationId) =>
                      approuver(v.id, confirmationId)
                    }
                  >
                    Approuver
                  </ConfirmationPasskey>
                  <Button variant="danger" onClick={() => refuser(v.id)}>
                    Refuser
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {active && protection && (
        <section>
          <h2>Votre protection</h2>
          <p>
            <strong>{nomAnge(protection.ange_id)}</strong> doit approuver vos
            virements à partir de{" "}
            <strong>{formaterMontant(protection.seuil_cents)}</strong>.
          </p>
          {retrait ? (
            <p>
              Retrait demandé. La protection reste active encore{" "}
              <Timer end={retrait} onEnd={recharger} />.
            </p>
          ) : (
            <>
              <p>
                Le retrait prend 3 jours : un fraudeur ne peut pas vous le faire
                faire pendant un appel.
              </p>
              <Button variant="secondary" onClick={retirer}>
                Retirer mon ange gardien
              </Button>
            </>
          )}
        </section>
      )}

      <section>
        <h2>{active ? "Baisser le seuil" : "Choisir mon ange gardien"}</h2>
        {amis.length === 0 ? (
          <p>
            Votre ange gardien doit être un ami checké.{" "}
            <Link href="/amis/check">Faire un Check</Link>
          </p>
        ) : (
          <form onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="ange">Ange gardien</label>
            <select
              id="ange"
              value={ange}
              disabled={active}
              onChange={(e) => setAnge(e.target.value)}
            >
              <option value="">Choisissez un ami</option>
              {amis.map((ami) => (
                <option key={ami.id} value={ami.id}>
                  {ami.prenom} {ami.nom}
                </option>
              ))}
            </select>
            <Field
              label="Seuil en dollars"
              hint={
                active
                  ? "Seul un seuil plus bas est possible tant que la protection est active."
                  : "Les virements à partir de ce montant attendront son accord."
              }
              inputMode="decimal"
              value={seuil}
              onChange={(e) => setSeuil(e.target.value)}
            />
            <ConfirmationPasskey
              operation="choisir-ange-gardien"
              disabled={ange === "" || seuilCents < 1}
              onConfirmation={choisir}
            >
              {active ? "Baisser le seuil" : "Choisir cet ange gardien"}
            </ConfirmationPasskey>
          </form>
        )}
      </section>
    </main>
  );
}
