import { expect, test, type Browser, type Page } from "@playwright/test";
import {
  brancherAuthentificateur,
  clientSupabase,
  confirmerOperation,
  courrielTest,
  ouvrirCompte,
  ouvrirSession,
  type Session,
} from "./outils";

// Connexion, confirmations, Check et récupération par passkey.
// Les sessions A, B et C viennent de vrais comptes de test, sans clé secrète.

let a: Session;
let b: Session;
let c: Session;
let courrielA = "";

// On ouvre un compte en gardant son courriel, qui sert à la récupération
async function ouvrirAvecCourriel(browser: Browser) {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  const courriel = courrielTest();
  await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  const session = { ...(await clientSupabase(contexte)), page, contexte };
  return { session, courriel };
}

// On ouvre un navigateur neuf avec un authentificateur vide, comme un téléphone neuf
async function navigateurVide(browser: Browser) {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  await brancherAuthentificateur(page);
  return { contexte, page };
}

// On remplit le formulaire de récupération et on l'envoie
async function recuperer(page: Page, courriel: string, code: string) {
  await page.goto("/recuperation");
  await page.getByLabel("Courriel").fill(courriel);
  await page.getByLabel("Code de récupération").fill(code);
  await page.getByRole("button", { name: "Récupérer mon compte" }).click();
}

test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const ouverture = await ouvrirAvecCourriel(browser);
  a = ouverture.session;
  courrielA = ouverture.courriel;
  b = await ouvrirSession(browser);
  c = await ouvrirSession(browser);
});

test.afterAll(async () => {
  for (const session of [a, b, c]) await session?.contexte.close();
});

test("un client se déconnecte puis se reconnecte avec sa passkey", async () => {
  const { page } = a;
  await page.goto("/accueil");
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.waitForURL("**/connexion");

  await page.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForURL("**/accueil");
  await expect(page.getByRole("heading", { name: /^Bonjour/ })).toBeVisible();

  // La déconnexion a fermé l'ancienne session, on relit donc le jeton
  a = { ...(await clientSupabase(a.contexte)), page, contexte: a.contexte };
});

test("un appareil sans passkey ne se connecte pas", async ({ browser }) => {
  const { contexte, page } = await navigateurVide(browser);
  await page.goto("/connexion");
  await page.getByRole("button", { name: "Se connecter" }).click();

  const statut = page.getByRole("status");
  await expect(statut).not.toHaveText(/^(|Confirmez sur votre appareil\.)$/, {
    timeout: 30_000,
  });
  console.log(`Connexion sans passkey ${await statut.textContent()}`);
  await expect(statut).toHaveText("Opération annulée. Réessayez.");
  expect(new URL(page.url()).pathname).toBe("/connexion");
  await contexte.close();
});

test("le Check refuse un code sans confirmation, le sien ou déjà utilisé", async () => {
  // A affiche son code Check
  const pourA = await confirmerOperation(a, "check", {});
  const { data: code, error } = await a.client.rpc("creer_code_check", {
    id_confirmation: pourA,
  });
  expect(error).toBeNull();

  // B valide sans confirmation
  const sansConfirmation = await b.client.rpc("valider_code_check", {
    code_check: code,
    id_confirmation: crypto.randomUUID(),
  });
  console.log(`Check sans confirmation ${sansConfirmation.error?.message}`);
  expect(sansConfirmation.error?.message).toBe(
    "Confirmation par passkey requise.",
  );

  // A valide son propre code
  const sonCode = await a.client.rpc("valider_code_check", {
    code_check: code,
    id_confirmation: await confirmerOperation(a, "check", {}),
  });
  console.log(`Check de son propre code ${sonCode.error?.message}`);
  expect(sonCode.error?.message).toBe(
    "Ce code est le vôtre. Faites scanner votre code par votre ami.",
  );

  // B valide le code, puis C essaie le même
  const parB = await b.client.rpc("valider_code_check", {
    code_check: code,
    id_confirmation: await confirmerOperation(b, "check", {}),
  });
  expect(parB.error).toBeNull();
  expect(parB.data).toBe("Test");

  const parC = await c.client.rpc("valider_code_check", {
    code_check: code,
    id_confirmation: await confirmerOperation(c, "check", {}),
  });
  console.log(`Check d'un code déjà utilisé ${parC.error?.message}`);
  expect(parC.error?.message).toBe(
    "Ce code Check a expiré ou a déjà servi. Demandez à votre ami d'en afficher un nouveau.",
  );
  const { data: amis } = await c.client.from("amis").select("ami_id");
  expect(amis).toEqual([]);
});

test("une confirmation ne sert que pour son opération", async () => {
  // A et B sont amis depuis le Check, seul le type de confirmation peut bloquer
  const { data: compte } = await a.client
    .from("comptes")
    .select("id")
    .eq("type", "cheque")
    .single();
  const virement = await a.client.rpc("creer_virement", {
    id_confirmation: await confirmerOperation(a, "check", {}),
    compte: compte?.id,
    beneficiaire_virement: b.id,
    montant: 100,
    motif_virement: "",
    delai_jours: 1,
  });
  console.log(
    `Virement avec une confirmation check ${virement.error?.message}`,
  );
  expect(virement.error?.message).toBe("Signature par passkey requise.");

  const { data: virements } = await a.client.from("virements").select("id");
  expect(virements).toEqual([]);
});

test("A récupère son compte sur un nouvel appareil avec son code", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  // A crée son code de récupération avec sa passkey depuis la page Sécurité
  await a.page.goto("/parametres/securite");
  await a.page.getByRole("button", { name: "Générer mon code" }).click();
  const code = await a.page
    .getByRole("alert")
    .filter({ hasText: "Votre code de récupération" })
    .locator("strong")
    .textContent();
  expect(code).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){5}$/);

  // Un téléphone neuf, sans passkey, récupère le compte et crée une nouvelle passkey
  const neuf = await navigateurVide(browser);
  await recuperer(neuf.page, courrielA, code ?? "");
  await neuf.page.waitForURL("**/parametres/securite", { timeout: 30_000 });
  await expect(
    neuf.page.getByRole("heading", { name: "Mes passkeys" }),
  ).toBeVisible();

  // On relève le nombre de passkeys affichées sur la page Sécurité
  const passkeys = neuf.page
    .locator("section")
    .filter({ has: neuf.page.getByRole("heading", { name: "Mes passkeys" }) })
    .getByRole("listitem");
  await expect(passkeys.first()).toBeVisible();
  console.log(`Passkeys de A après la récupération ${await passkeys.count()}`);
  await expect(passkeys).toHaveCount(2);

  // La nouvelle session donne bien accès à l'accueil de A
  await neuf.page.goto("/accueil");
  await expect(
    neuf.page.getByRole("heading", { name: /^Bonjour/ }),
  ).toBeVisible();
  await neuf.contexte.close();

  // Le même code ne sert pas une deuxième fois, et un code faux est refusé
  for (const essai of [code ?? "", "0000-0000-0000-0000-0000-0000"]) {
    const autre = await navigateurVide(browser);
    await recuperer(autre.page, courrielA, essai);
    await expect(autre.page.getByRole("status")).toHaveText(
      "Courriel ou code de récupération incorrect.",
    );
    expect(new URL(autre.page.url()).pathname).toBe("/recuperation");
    await autre.contexte.close();
  }
});
