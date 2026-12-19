import fs from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  expect,
  type Browser,
  type BrowserContext,
  type CDPSession,
  type Page,
} from "@playwright/test";

// Outils partagés par les tests de bout en bout.

let dernierHorodatage = 0;

// On crée un courriel unique pour chaque compte de test
export function courrielTest() {
  dernierHorodatage = Math.max(Date.now(), dernierHorodatage + 1);
  return `t20-${dernierHorodatage}@example.com`;
}

// On lit seulement l'adresse du projet et la clé publishable
// Comme Next.js on prend .env.local en priorité puis .env
function lireEnvironnement() {
  const fichiers = [".env.local", ".env"]
    .filter((fichier) => fs.existsSync(fichier))
    .map((fichier) => fs.readFileSync(fichier, "utf8"));
  const valeur = (nom: string) => {
    for (const contenu of fichiers) {
      const ligne = contenu.match(new RegExp(`^${nom}=(.*)$`, "m"));
      if (ligne) return ligne[1].trim().replace(/^["']|["']$/g, "");
    }
    throw new Error(`${nom} manque dans .env.local et dans .env`);
  };
  return {
    url: valeur("NEXT_PUBLIC_SUPABASE_URL"),
    cle: valeur("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  };
}

// Un authentificateur virtuel et la session CDP qui le pilote
export type Authentificateur = { cdp: CDPSession; authenticatorId: string };

// On branche un authentificateur virtuel qui accepte tout de suite, comme un NIP déjà saisi
export async function brancherAuthentificateur(
  page: Page,
): Promise<Authentificateur> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    },
  );
  return { cdp, authenticatorId };
}

// On ouvre un compte par passkey et on attend l'arrivée sur l'accueil
export async function ouvrirCompte(page: Page, courriel: string) {
  const authentificateur = await brancherAuthentificateur(page);
  await page.goto("/inscription");
  await page.getByLabel("Prénom").fill("Test");
  await page.getByLabel("Nom", { exact: true }).fill("T20");
  await page.getByLabel("Courriel").fill(courriel);
  await page.getByRole("button", { name: "Ouvrir mon compte" }).click();
  await page.waitForURL("**/accueil", { timeout: 30_000 });
  return authentificateur;
}

// On relit le jeton d'accès dans le cookie de session de Supabase
async function jetonAcces(contexte: BrowserContext) {
  const morceaux = (await contexte.cookies())
    .filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
  if (morceaux.length === 0)
    throw new Error("Aucune session dans le navigateur");
  let valeur = decodeURIComponent(morceaux.map((c) => c.value).join(""));
  if (valeur.startsWith("base64-")) {
    valeur = Buffer.from(valeur.slice(7), "base64url").toString("utf8");
  }
  return JSON.parse(valeur).access_token as string;
}

// On crée un client Supabase qui agit avec la session du navigateur
export async function clientSupabase(contexte: BrowserContext) {
  const { url, cle } = lireEnvironnement();
  const jeton = await jetonAcces(contexte);
  const client = createClient(url, cle, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${jeton}` } },
  });
  const { sub } = JSON.parse(
    Buffer.from(jeton.split(".")[1], "base64url").toString("utf8"),
  );
  return { client, id: sub as string };
}

// Un compte de test avec son navigateur et son client Supabase
export type Session = {
  client: SupabaseClient;
  id: string;
  page: Page;
  contexte: BrowserContext;
  authentificateur?: Authentificateur;
};

// On ouvre un compte dans un nouveau contexte et on affiche son courriel
export async function ouvrirSession(browser: Browser): Promise<Session> {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  const courriel = courrielTest();
  const authentificateur = await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  return {
    ...(await clientSupabase(contexte)),
    page,
    contexte,
    authentificateur,
  };
}

// Le premier affiche son code Check et le second le valide avec sa passkey
export async function faireCheck(premier: Session, second: Session) {
  await premier.page.goto("/amis/check");
  const reponseCode = premier.page.waitForResponse("**/rpc/creer_code_check");
  await premier.page.getByRole("button", { name: "Afficher mon code" }).click();
  const code = (await (await reponseCode).json()) as string;

  await second.page.goto(`/amis/check?code=${code}`);
  await second.page.getByRole("button", { name: "Valider le Check" }).click();
  await expect(second.page.getByText("Check réussi")).toBeVisible();
}

// On obtient une vraie confirmation signée, comme le bouton ConfirmationPasskey
// La fonction Edge crée le défi, puis l'authentificateur virtuel de la page le signe
// La page doit être ouverte sur le site, car la passkey est liée à son domaine
export async function confirmerOperation(
  session: Session,
  operation: string,
  details: Record<string, unknown>,
): Promise<string> {
  const { url, cle } = lireEnvironnement();
  const jeton = await jetonAcces(session.contexte);
  if (!session.page.url().startsWith("http")) await session.page.goto("/");

  return session.page.evaluate(
    async ({ url, cle, jeton, operation, details }) => {
      // On appelle la fonction Edge depuis la page, qui donne la bonne origine
      const appeler = async (corps: object) => {
        const reponse = await fetch(`${url}/functions/v1/passkeys`, {
          method: "POST",
          headers: {
            apikey: cle,
            Authorization: `Bearer ${jeton}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(corps),
        });
        const donnees = await reponse.json();
        if (!reponse.ok) throw new Error(donnees.erreur ?? "Erreur Edge");
        return donnees;
      };
      const versOctets = (texte: string) =>
        Uint8Array.from(
          atob(texte.replace(/-/g, "+").replace(/_/g, "/")),
          (c) => c.charCodeAt(0),
        );
      const versTexte = (octets: ArrayBuffer) =>
        btoa(String.fromCharCode(...new Uint8Array(octets)))
          .replace(/\+/g, "-")
          .replace(/\//g, "_")
          .replace(/=+$/, "");

      const { defiId, options } = await appeler({
        action: "confirmation-options",
        operation,
        details,
      });
      const passkey = (await navigator.credentials.get({
        publicKey: {
          challenge: versOctets(options.challenge),
          rpId: options.rpId,
          timeout: options.timeout,
          userVerification: options.userVerification,
          allowCredentials: (options.allowCredentials ?? []).map(
            (c: { id: string; transports?: AuthenticatorTransport[] }) => ({
              type: "public-key" as const,
              id: versOctets(c.id),
              transports: c.transports,
            }),
          ),
        },
      })) as PublicKeyCredential;
      const signature = passkey.response as AuthenticatorAssertionResponse;

      const { confirmationId } = await appeler({
        action: "confirmation-verifier",
        defiId,
        reponse: {
          id: passkey.id,
          rawId: versTexte(passkey.rawId),
          type: passkey.type,
          response: {
            clientDataJSON: versTexte(signature.clientDataJSON),
            authenticatorData: versTexte(signature.authenticatorData),
            signature: versTexte(signature.signature),
            userHandle: signature.userHandle
              ? versTexte(signature.userHandle)
              : undefined,
          },
          clientExtensionResults: {},
          authenticatorAttachment: passkey.authenticatorAttachment,
        },
      });
      return confirmationId as string;
    },
    { url, cle, jeton, operation, details },
  );
}

// On envoie un virement confirmé par la passkey, avec les détails que la page signerait
export async function virerAvecPasskey(
  session: Session,
  virement: {
    compte: string;
    beneficiaire: string;
    montant: number;
    motif: string;
    delai: number;
  },
) {
  const confirmationId = await confirmerOperation(session, "envoyer-virement", {
    compte: virement.compte,
    beneficiaire: virement.beneficiaire,
    montant_cents: virement.montant,
    motif: virement.motif,
    delai_jours: virement.delai,
  });
  return session.client.rpc("creer_virement", {
    id_confirmation: confirmationId,
    compte: virement.compte,
    beneficiaire_virement: virement.beneficiaire,
    montant: virement.montant,
    motif_virement: virement.motif,
    delai_jours: virement.delai,
  });
}
