"use client";

// Page Sécurité, gestion des passkeys (T31) et code de récupération (T15).
//
// Pourquoi plusieurs passkeys ?
// Une passkey reste dans son appareil et ne peut pas être copiée. Avec une seule passkey,
// perdre son téléphone veut dire perdre l'accès au compte. Le client en ajoute donc une
// sur un deuxième appareil, et supprime celle d'un appareil perdu.
//
// Pourquoi une confirmation avant chaque action ?
// Un pirate qui aurait volé la session ne doit rien pouvoir changer. Ajouter ou supprimer
// une passkey et créer un code de récupération demandent d'abord une passkey existante.
// La suppression signe aussi l'identifiant de la passkey visée, pour qu'on ne puisse pas
// en supprimer une autre avec la même confirmation.
//
// Actions
//   ajouter       nouvelle passkey, par la fonction Edge (étapes ajout-options et ajout-verifier)
//   supprimer     fonction SQL supprimer_passkey, refusée s'il ne reste qu'une passkey
//   genererCode   fonction SQL creer_code_recuperation, le code n'est affiché qu'une fois
//                 et seule son empreinte est gardée dans la base
//
// "use client", car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { creerClient } from "@/lib/supabase/client";
import { ajouterPasskey } from "@/lib/webauthn";

type Passkey = {
  id: number;
  transports: string[];
  date_creation: string;
  date_derniere_utilisation: string | null;
};
type Donnees = { passkeys: Passkey[]; dateCode: string | null };

// Mise en forme
// Type d'appareil, deviné à partir des moyens de communication de la passkey,
// et dates (6 décembre 2026).

function typeAppareil(transports: string[]): string {
  if (transports.includes("hybrid")) return "Téléphone";
  if (transports.includes("usb") || transports.includes("nfc")) {
    return "Clé de sécurité";
  }
  if (transports.includes("internal")) {
    return "Appareil avec empreinte, visage ou NIP";
  }
  return "Appareil";
}

function formaterDate(date: string): string {
  return new Date(date).toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Lecture des données
// Passkeys du client connecté et date de son code de récupération, ou null sans session.
// Le RLS ne renvoie que ses propres lignes.
async function lireDonnees(): Promise<Donnees | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const [passkeys, code] = await Promise.all([
    supabase
      .from("passkeys")
      .select("id, transports, date_creation, date_derniere_utilisation")
      .order("date_creation"),
    supabase.from("codes_recuperation").select("date_creation").maybeSingle(),
  ]);
  if (passkeys.error) throw new Error(passkeys.error.message);

  return {
    passkeys: passkeys.data,
    dateCode: code.data?.date_creation ?? null,
  };
}

export default function PageSecurite() {
  // undefined pendant le chargement, null sans session.
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [message, setMessage] = useState("");
  // Code de récupération, affiché une seule fois juste après sa création.
  const [nouveauCode, setNouveauCode] = useState("");
  // Change après chaque action, pour relire les données.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setMessage(e.message));
  }, [version]);

  // Actions confirmées par passkey

  async function ajouter(confirmationId: string) {
    setMessage("");
    await ajouterPasskey(confirmationId);
    setMessage("Nouvelle passkey ajoutée.");
    setVersion((v) => v + 1);
  }

  async function supprimer(idPasskey: number, confirmationId: string) {
    setMessage("");
    const { error } = await creerClient().rpc("supprimer_passkey", {
      id_confirmation: confirmationId,
      id_passkey: idPasskey,
    });
    if (error) throw new Error(error.message);
    setMessage(
      "Passkey supprimée. Retirez-la aussi des réglages de l'appareil.",
    );
    setVersion((v) => v + 1);
  }

  async function genererCode(confirmationId: string) {
    const { data: code, error } = await creerClient().rpc(
      "creer_code_recuperation",
      { id_confirmation: confirmationId },
    );
    if (error) throw new Error(error.message);
    setNouveauCode(code);
    setVersion((v) => v + 1);
  }

  // Affichage
  // Sans session, un lien de connexion. Sinon, les passkeys puis le code de récupération.

  if (donnees === undefined && !message) return null;

  if (donnees === null) {
    return (
      <main>
        <h1>Sécurité</h1>
        <p>
          Connectez-vous pour gérer vos passkeys.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      </main>
    );
  }

  const passkeys = donnees?.passkeys ?? [];
  const dateCode = donnees?.dateCode ?? null;
  const dernierePasskey = passkeys.length <= 1;

  return (
    <main>
      <h1>Sécurité</h1>

      <p role="status">{message}</p>

      <section>
        <h2>Mes passkeys</h2>
        <p>
          Vos passkeys remplacent le mot de passe. Ajoutez-en une sur un
          deuxième appareil pour ne jamais perdre l&apos;accès à votre compte.
        </p>
        <ul>
          {passkeys.map((passkey) => (
            <li key={passkey.id}>
              <strong>{typeAppareil(passkey.transports)}</strong>
              <br />
              Ajoutée le {formaterDate(passkey.date_creation)}
              {" - "}
              {passkey.date_derniere_utilisation
                ? `utilisée le ${formaterDate(passkey.date_derniere_utilisation)}`
                : "jamais utilisée"}
              <ConfirmationPasskey
                operation="supprimer-passkey"
                details={{ passkey: passkey.id }}
                variant="danger"
                disabled={dernierePasskey}
                onConfirmation={(confirmationId) =>
                  supprimer(passkey.id, confirmationId)
                }
              >
                Supprimer
              </ConfirmationPasskey>
            </li>
          ))}
        </ul>
        {dernierePasskey && (
          <p>
            Vous n&apos;avez qu&apos;une passkey. Ajoutez-en une autre avant de
            la supprimer.
          </p>
        )}
        <ConfirmationPasskey
          operation="ajouter-passkey"
          variant="secondary"
          onConfirmation={ajouter}
        >
          Ajouter une passkey
        </ConfirmationPasskey>
      </section>

      <section>
        <h2>Code de récupération</h2>
        <p>
          Si vous perdez tous vos appareils, ce code permet de récupérer votre
          compte. Notez-le sur papier et ne le donnez jamais, même à Noclone.
        </p>

        {nouveauCode ? (
          <div role="alert">
            <p>
              Votre code de récupération <strong>{nouveauCode}</strong>
            </p>
            <p>
              Notez-le maintenant, il ne sera plus affiché. L&apos;ancien code
              ne fonctionne plus.
            </p>
          </div>
        ) : (
          <p>
            {dateCode
              ? `Code créé le ${formaterDate(dateCode)}.`
              : "Vous n'avez pas encore de code de récupération."}
          </p>
        )}

        <ConfirmationPasskey
          operation="code-recuperation"
          variant="secondary"
          onConfirmation={genererCode}
        >
          {dateCode ? "Générer un nouveau code" : "Générer mon code"}
        </ConfirmationPasskey>
      </section>

      <section>
        <h2>Ange gardien</h2>
        <p>
          Un ami checké donne son accord avant vos gros virements. Un fraudeur
          au téléphone devra aussi le convaincre.
        </p>
        <Link href="/parametres/ange-gardien">Gérer mon ange gardien</Link>
      </section>
    </main>
  );
}
