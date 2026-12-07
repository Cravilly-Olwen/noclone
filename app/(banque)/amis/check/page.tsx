"use client";

// Page du Check entre amis (T15).
// Sans code dans l'adresse, le client affiche son propre code QR après une confirmation par passkey.
// Avec un code (adresse ouverte en scannant le QR d'un ami), le client valide le Check
// après une confirmation par passkey, et les deux deviennent amis checkés.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/ConfirmationPasskey";
import { Timer } from "@/components/ui/Timer";
import { creerClient } from "@/lib/supabase/client";

// Durée de validité d'un code Check, la même que dans la migration.
const DUREE_CODE = 2 * 60 * 1000;

// Date du dernier Check de chaque ami du client connecté, par identifiant d'ami.
async function lireDatesCheck(): Promise<Map<string, string>> {
  const { data, error } = await creerClient()
    .from("amis")
    .select("ami_id, date_check");
  if (error) throw new Error(error.message);
  return new Map(data.map((ligne) => [ligne.ami_id, ligne.date_check]));
}

// Prénom d'un ami, lisible grâce au RLS une fois le Check fait.
async function lirePrenom(amiId: string): Promise<string> {
  const { data } = await creerClient()
    .from("clients")
    .select("prenom")
    .eq("id", amiId)
    .maybeSingle();
  return data?.prenom ?? "votre ami";
}

export default function PageCheck() {
  // null tant que la page n'a pas vérifié la session.
  const [connecte, setConnecte] = useState<boolean | null>(null);
  // Code présent dans l'adresse, quand on arrive en scannant le QR d'un ami.
  const [codeAmi, setCodeAmi] = useState<string | null>(null);
  // Code QR affiché et heure de fin de validité.
  const [qr, setQr] = useState<{ image: string; lien: string; fin: number }>();
  const [resultat, setResultat] = useState("");

  useEffect(() => {
    creerClient()
      .auth.getSession()
      .then(({ data }) => {
        setCodeAmi(new URLSearchParams(window.location.search).get("code"));
        setConnecte(data.session !== null);
      });
  }, []);

  // Pendant que le QR est affiché, on regarde toutes les trois secondes
  // si un ami vient de valider le Check (nouvel ami ou nouvelle date de Check).
  useEffect(() => {
    if (!qr) return;
    const datesAvant = lireDatesCheck();

    const minuterie = setInterval(async () => {
      const avant = await datesAvant.catch(() => null);
      const maintenant = await lireDatesCheck().catch(() => null);
      if (!avant || !maintenant) return;

      for (const [amiId, date] of maintenant) {
        if (avant.get(amiId) !== date) {
          clearInterval(minuterie);
          const prenom = await lirePrenom(amiId);
          setResultat(
            `Check réussi. Vous et ${prenom} êtes maintenant amis checkés.`,
          );
          setQr(undefined);
          return;
        }
      }
    }, 3000);

    return () => clearInterval(minuterie);
  }, [qr]);

  // Affiche le code QR du client, après la confirmation par passkey.
  async function afficherCode(confirmationId: string) {
    const { data: code, error } = await creerClient().rpc("creer_code_check", {
      id_confirmation: confirmationId,
    });
    if (error) throw new Error(error.message);

    const lien = `${window.location.origin}/amis/check?code=${code}`;
    const image = await QRCode.toDataURL(lien, { width: 280, margin: 2 });
    setResultat("");
    setQr({ image, lien, fin: Date.now() + DUREE_CODE });
  }

  // Valide le code Check d'un ami, après la confirmation par passkey.
  async function validerCode(confirmationId: string) {
    const { data: prenom, error } = await creerClient().rpc(
      "valider_code_check",
      { code_check: codeAmi, id_confirmation: confirmationId },
    );
    if (error) throw new Error(error.message);
    // Le code ne sert plus, on le retire de l'adresse.
    window.history.replaceState(null, "", "/amis/check");
    setCodeAmi(null);
    setResultat(
      `Check réussi. Vous et ${prenom} êtes maintenant amis checkés.`,
    );
  }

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
          <p>
            Faites-le seulement si votre ami est devant vous. Confirmez ensuite
            avec votre empreinte, votre visage ou votre NIP.
          </p>
          <ConfirmationPasskey operation="check" onConfirmation={validerCode}>
            Valider le Check
          </ConfirmationPasskey>
        </section>
      ) : (
        <section>
          <h2>Mon code Check</h2>
          <p>
            Faites le Check une seule fois, en personne. Votre ami scanne votre
            code avec l&apos;appareil photo de son téléphone. Ensuite, vos
            demandes d&apos;argent seront signées par vos passkeys, et un compte
            piraté ne pourra plus rien vous réclamer.
          </p>

          {qr ? (
            <div>
              {/* Le QR est une image générée, next/image n'apporte rien ici. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qr.image}
                width={280}
                height={280}
                alt="Code QR du Check, à scanner par votre ami"
              />
              <p>
                Valable encore{" "}
                <Timer end={qr.fin} onEnd={() => setQr(undefined)} />
              </p>
              <p>
                Pour tester sur un seul ordinateur, ouvrez ce lien dans un autre
                navigateur connecté avec un autre compte{" "}
                <a href={qr.lien}>{qr.lien}</a>
              </p>
            </div>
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

      {/* Résultat du Check, annoncé par les lecteurs d'écran */}
      <p role="status">{resultat}</p>

      <p>
        <Link href="/amis">Voir mes amis</Link>
      </p>
    </main>
  );
}
