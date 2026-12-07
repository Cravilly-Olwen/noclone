"use client";

// Page Sécurité : gestion des passkeys (T31) et code de récupération (T15).
// Le client voit ses passkeys, en ajoute une sur un autre appareil et supprime celle
// d'un appareil perdu. Ajouter ou supprimer demande d'abord une confirmation avec
// une passkey existante, pour qu'un pirate qui aurait volé la session ne puisse rien changer.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { creerClient } from "@/lib/supabase/client";
import { ajouterPasskey } from "@/lib/webauthn";

type Passkey = {
  id: number;
  transports: string[];
  dateCreation: string;
  dateDerniereUtilisation: string | null;
};

// Type d'appareil, déduit des moyens de communication indiqués par l'appareil.
function typeAppareil(transports: string[]): string {
  if (transports.includes("hybrid")) return "Téléphone";
  if (transports.includes("usb") || transports.includes("nfc")) {
    return "Clé de sécurité";
  }
  if (transports.includes("internal")) {
    return "Appareil avec empreinte, visage ou NIP (Windows Hello, Face ID)";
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

// Date de création du code de récupération du client connecté, ou null s'il n'en a pas.
// Le code lui-même n'est jamais stocké, seulement son empreinte.
async function lireDateCode(): Promise<string | null> {
  const { data } = await creerClient()
    .from("codes_recuperation")
    .select("date_creation")
    .maybeSingle();
  return data?.date_creation ?? null;
}

// Passkeys du client connecté, ou null sans session. Le RLS ne renvoie que les siennes.
async function lirePasskeys(): Promise<Passkey[] | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { data, error } = await supabase
    .from("passkeys")
    .select("id, transports, date_creation, date_derniere_utilisation")
    .order("date_creation");
  if (error) throw new Error(error.message);

  return data.map((ligne) => ({
    id: ligne.id,
    transports: ligne.transports,
    dateCreation: ligne.date_creation,
    dateDerniereUtilisation: ligne.date_derniere_utilisation,
  }));
}

export default function PageSecurite() {
  // undefined pendant le chargement, null sans session.
  const [passkeys, setPasskeys] = useState<Passkey[] | null>();
  const [message, setMessage] = useState("");
  // Code de récupération, affiché une seule fois juste après sa création.
  const [dateCode, setDateCode] = useState<string | null>(null);
  const [nouveauCode, setNouveauCode] = useState("");

  function recharger() {
    lirePasskeys()
      .then(setPasskeys)
      .catch((e: Error) => setMessage(e.message));
    lireDateCode().then(setDateCode);
  }

  useEffect(() => {
    lirePasskeys()
      .then(setPasskeys)
      .catch((e: Error) => setMessage(e.message));
    lireDateCode().then(setDateCode);
  }, []);

  // Génère un nouveau code de récupération, après la confirmation par passkey.
  async function genererCode(confirmationId: string) {
    const { data: code, error } = await creerClient().rpc(
      "creer_code_recuperation",
      { id_confirmation: confirmationId },
    );
    if (error) throw new Error(error.message);
    setNouveauCode(code);
    recharger();
  }

  // Ajoute une passkey, après la confirmation avec une passkey existante.
  async function ajouter(confirmationId: string) {
    setMessage("");
    await ajouterPasskey(confirmationId);
    setMessage("Nouvelle passkey ajoutée.");
    recharger();
  }

  // Supprime une passkey, après une confirmation portant sur cette passkey précise.
  async function supprimer(idPasskey: number, confirmationId: string) {
    setMessage("");
    const { error } = await creerClient().rpc("supprimer_passkey", {
      id_confirmation: confirmationId,
      id_passkey: idPasskey,
    });
    if (error) throw new Error(error.message);
    setMessage(
      "Passkey supprimée. Retirez-la aussi des réglages de l’appareil concerné.",
    );
    recharger();
  }

  if (passkeys === undefined && !message) return null;

  if (passkeys === null) {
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

  const liste = passkeys ?? [];

  return (
    <main>
      <h1>Sécurité</h1>
      <p>
        Vos passkeys remplacent le mot de passe. Chacune reste dans son appareil
        et ne peut pas être copiée. Ajoutez-en une sur un deuxième appareil pour
        ne jamais perdre l’accès à votre compte.
      </p>

      {/* Résultat des actions, annoncé par les lecteurs d'écran */}
      <p role="status">{message}</p>

      <h2>Mes passkeys</h2>
      <ul>
        {liste.map((passkey) => (
          <li key={passkey.id}>
            <strong>{typeAppareil(passkey.transports)}</strong>
            <br />
            Ajoutée le {formaterDate(passkey.dateCreation)}
            {" · "}
            {passkey.dateDerniereUtilisation
              ? `utilisée le ${formaterDate(passkey.dateDerniereUtilisation)}`
              : "jamais utilisée"}
            <ConfirmationPasskey
              operation="supprimer-passkey"
              details={{ passkey: passkey.id }}
              variant="danger"
              disabled={liste.length <= 1}
              onConfirmation={(confirmationId) =>
                supprimer(passkey.id, confirmationId)
              }
            >
              Supprimer
            </ConfirmationPasskey>
          </li>
        ))}
      </ul>
      {liste.length <= 1 && (
        <p>
          Vous n’avez qu’une passkey. Ajoutez-en une autre avant de pouvoir la
          supprimer.
        </p>
      )}

      <h2>Code de récupération</h2>
      <p>
        Si vous perdez tous vos appareils, ce code vous permet de récupérer
        votre compte et de créer une nouvelle passkey. Notez-le sur papier et
        gardez-le en lieu sûr. Ne le donnez jamais, même à un conseiller
        Noclone.
      </p>

      {nouveauCode ? (
        <div role="alert">
          <p>
            Votre code de récupération <strong>{nouveauCode}</strong>
          </p>
          <p>
            Notez-le maintenant, il ne sera plus jamais affiché. L’ancien code,
            s’il y en avait un, ne fonctionne plus.
          </p>
        </div>
      ) : (
        <p>
          {dateCode
            ? `Code créé le ${formaterDate(dateCode)}. Générez-en un nouveau si vous l’avez perdu.`
            : "Vous n’avez pas encore de code de récupération."}
        </p>
      )}

      <ConfirmationPasskey
        operation="code-recuperation"
        variant="secondary"
        onConfirmation={genererCode}
      >
        {dateCode ? "Générer un nouveau code" : "Générer mon code"}
      </ConfirmationPasskey>

      <h2>Ajouter une passkey</h2>
      <p>
        Confirmez d’abord avec une de vos passkeys, puis choisissez le nouvel
        appareil, par exemple votre téléphone ou une clé de sécurité.
      </p>
      <ConfirmationPasskey
        operation="ajouter-passkey"
        variant="secondary"
        onConfirmation={ajouter}
      >
        Ajouter une passkey
      </ConfirmationPasskey>
    </main>
  );
}
