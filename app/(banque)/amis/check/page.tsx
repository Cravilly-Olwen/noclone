"use client";

// Page du Check entre amis (T15).
//
// Pourquoi un Check ?
// Un pirate qui vole un compte Instagram ou Snapchat écrit aux amis pour leur demander de l'argent.
// Avec le Check, deux amis se rencontrent une seule fois en personne et lient leurs comptes Noclone.
// Ensuite, leurs demandes d'argent sont signées par passkey, et une demande inventée
// par un pirate est aussitôt repérée.
//
// Déroulement
//   1. Le client confirme avec sa passkey, et la page affiche son code QR pendant deux minutes.
//   2. L'ami scanne le code, ce qui ouvre cette page avec le code dans l'adresse.
//   3. L'ami confirme à son tour avec sa passkey, et les deux deviennent amis checkés.
//   4. Pendant ce temps, la page du client vérifie toutes les trois secondes si le Check a réussi.
//
// Fonctions SQL utilisées
//   creer_code_check     crée le code, après la confirmation par passkey
//   valider_code_check   lie les deux comptes et renvoie le prénom de l'ami
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { QrCheck } from "@/components/amis/QrCheck";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { creerClient } from "@/lib/supabase/client";

// Durée de validité d'un code Check, la même que dans la migration.
const DUREE_CODE = 2 * 60 * 1000;

// Lecture des amis
// Date du dernier Check de chaque ami, et prénom d'un ami (lisible grâce au RLS après le Check).

async function lireDatesCheck(): Promise<Map<string, string>> {
  const { data, error } = await creerClient()
    .from("amis")
    .select("ami_id, date_check");
  if (error) throw new Error(error.message);
  return new Map(data.map((ligne) => [ligne.ami_id, ligne.date_check]));
}

async function lirePrenom(amiId: string): Promise<string> {
  const { data } = await creerClient()
    .from("clients")
    .select("prenom")
    .eq("id", amiId)
    .maybeSingle();
  return data?.prenom ?? "votre ami";
}

const messageReussite = (prenom: string) =>
  `Check réussi. Vous et ${prenom} êtes maintenant amis checkés.`;

export default function PageCheck() {
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [codeAmi, setCodeAmi] = useState<string | null>(null);
  const [qr, setQr] = useState<{ lien: string; fin: number } | null>(null);
  const [resultat, setResultat] = useState("");

  // Session et code présent dans l'adresse, quand on arrive en scannant le QR d'un ami.
  useEffect(() => {
    creerClient()
      .auth.getSession()
      .then(({ data }) => {
        setCodeAmi(new URLSearchParams(window.location.search).get("code"));
        setConnecte(data.session !== null);
      });
  }, []);

  // Attente du Check
  // Tant que le QR est affiché, on compare les dates de Check toutes les trois secondes.
  // Un nouvel ami, ou une nouvelle date pour un ami existant, veut dire que le Check a réussi.
  useEffect(() => {
    if (!qr) return;
    const datesAvant = lireDatesCheck();

    const minuterie = setInterval(async () => {
      const avant = await datesAvant.catch(() => null);
      const maintenant = await lireDatesCheck().catch(() => null);
      if (!avant || !maintenant) return;

      const amiId = [...maintenant.keys()].find(
        (id) => avant.get(id) !== maintenant.get(id),
      );
      if (!amiId) return;

      clearInterval(minuterie);
      setResultat(messageReussite(await lirePrenom(amiId)));
      setQr(null);
    }, 3000);

    return () => clearInterval(minuterie);
  }, [qr]);

  // Actions confirmées par passkey
  // afficherCode crée le code du client, validerCode valide celui d'un ami.

  async function afficherCode(confirmationId: string) {
    const { data: code, error } = await creerClient().rpc("creer_code_check", {
      id_confirmation: confirmationId,
    });
    if (error) throw new Error(error.message);
    setResultat("");
    setQr({
      lien: `${window.location.origin}/amis/check?code=${code}`,
      fin: Date.now() + DUREE_CODE,
    });
  }

  async function validerCode(confirmationId: string) {
    const { data: prenom, error } = await creerClient().rpc(
      "valider_code_check",
      { code_check: codeAmi, id_confirmation: confirmationId },
    );
    if (error) throw new Error(error.message);
    // Le code ne sert plus, on le retire de l'adresse.
    window.history.replaceState(null, "", "/amis/check");
    setCodeAmi(null);
    setResultat(messageReussite(prenom));
  }

  // Affichage
  // Sans session, un lien de connexion. Avec un code d'ami, la validation.
  // Sinon, le code QR du client.

  if (connecte === null) return null;

  if (!connecte) {
    return (
      <main>
        <h1>Le Check</h1>
        <p>
          Connectez-vous pour faire le Check.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
        {codeAmi && <p>Scannez ensuite à nouveau le code de votre ami.</p>}
      </main>
    );
  }

  return (
    <main>
      <h1>Le Check</h1>

      {codeAmi ? (
        <section>
          <h2>Valider le Check de votre ami</h2>
          <p>Faites-le seulement si votre ami est devant vous.</p>
          <ConfirmationPasskey operation="check" onConfirmation={validerCode}>
            Valider le Check
          </ConfirmationPasskey>
        </section>
      ) : (
        <section>
          <h2>Mon code Check</h2>
          <p>
            À faire une seule fois, en personne. Votre ami scanne votre code
            avec l&apos;appareil photo de son téléphone.
          </p>
          {qr ? (
            <QrCheck lien={qr.lien} fin={qr.fin} onFin={() => setQr(null)} />
          ) : (
            <ConfirmationPasskey
              operation="check"
              onConfirmation={afficherCode}
            >
              Afficher mon code
            </ConfirmationPasskey>
          )}
        </section>
      )}

      <p role="status">{resultat}</p>

      <p>
        <Link href="/amis">Voir mes amis</Link>
      </p>
    </main>
  );
}
