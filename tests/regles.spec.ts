import { expect, test, type Page } from "@playwright/test";
import { faireCheck, ouvrirSession, type Session } from "./outils";

// Les fonctions SQL doivent appliquer les règles même si on contourne les pages.
// On ouvre trois comptes A, B et C. Seuls B et C font le Check.
// B appelle ensuite les fonctions directement avec sa session.

let a: Session;
let b: Session;
let c: Session;
let chequeB = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  a = await ouvrirSession(browser);
  b = await ouvrirSession(browser);
  c = await ouvrirSession(browser);
  await faireCheck(b, c);

  const comptes = await b.client
    .from("comptes")
    .select("id")
    .eq("type", "cheque")
    .single();
  chequeB = comptes.data?.id ?? "";
});

test.afterAll(async () => {
  for (const session of [a, b, c]) await session?.contexte.close();
});

// On appelle creer_virement depuis le compte chèques de B
function virer(beneficiaire: string, montant: number, delai: number) {
  return b.client.rpc("creer_virement", {
    compte: chequeB,
    beneficiaire_virement: beneficiaire,
    montant,
    motif_virement: "Test T11",
    delai_jours: delai,
  });
}

// On remplit le formulaire de demande d'argent de B vers C
async function remplirDemande(page: Page, motif: string) {
  await page.goto("/amis");
  await page.getByLabel("Ami", { exact: true }).selectOption(c.id);
  await page.getByLabel("Montant ($)").fill("12,34");
  await page.getByLabel("Motif").fill(motif);
}

test("Un virement vers un non-ami est refusé", async () => {
  const refus = await virer(a.id, 100, 1);
  console.log(`Virement vers A ${refus.error?.message ?? "accepté"}`);
  expect(refus.error?.message).toContain("ami checké");

  const virements = await b.client
    .from("virements")
    .select("id")
    .eq("beneficiaire_id", a.id);
  expect(virements.data).toEqual([]);
});

test("Un délai de 0 ou de 31 jours est refusé", async () => {
  for (const delai of [0, 31]) {
    const refus = await virer(c.id, 100, delai);
    console.log(`Délai de ${delai} jours ${refus.error?.message ?? "accepté"}`);
    expect(refus.error?.message).toContain("entre 1 et 30 jours");
  }

  // On vérifie que le même virement passe avec 30 jours puis on l'annule
  const accepte = await virer(c.id, 100, 30);
  expect(accepte.error).toBeNull();
  const annulation = await b.client.rpc("annuler_virement", {
    id_virement: accepte.data,
  });
  expect(annulation.error).toBeNull();
});

test("Un virement plus gros que le solde est refusé", async () => {
  // Le disponible est le solde moins les virements en attente
  const operations = await b.client
    .from("operations")
    .select("montant_cents")
    .eq("compte_id", chequeB);
  const enAttente = await b.client
    .from("virements")
    .select("montant_cents")
    .eq("compte_id", chequeB)
    .eq("statut", "en_attente");
  const somme = (lignes: { montant_cents: number }[] | null) =>
    (lignes ?? []).reduce((total, l) => total + l.montant_cents, 0);
  const disponible = somme(operations.data) - somme(enAttente.data);
  console.log(`Disponible sur le compte chèques de B ${disponible} cents`);

  const refus = await virer(c.id, disponible + 1, 1);
  console.log(`Virement de ${disponible + 1} cents ${refus.error?.message}`);
  expect(refus.error?.message).toBe("Solde insuffisant.");
});

test("Une demande d'argent de plus de 1 000 $ est refusée", async () => {
  const { page } = b;
  // La page bloque ce montant, on le change donc dans les requêtes comme un fraudeur
  let signee = false;
  await page.route("**/functions/v1/passkeys", async (route) => {
    const corps = route.request().postDataJSON();
    if (corps?.action !== "confirmation-options") return route.continue();
    corps.details.montant_cents = 100001;
    signee = true;
    await route.continue({ postData: JSON.stringify(corps) });
  });
  await page.route("**/rpc/creer_demande_argent_vers", async (route) => {
    const corps = route.request().postDataJSON();
    corps.montant = 100001;
    await route.continue({ postData: JSON.stringify(corps) });
  });

  await remplirDemande(page, "Test T11 plafond");
  const reponse = page.waitForResponse("**/rpc/creer_demande_argent_vers");
  await page.getByRole("button", { name: "Signer la demande" }).click();
  const refus = await (await reponse).json();
  console.log(`Demande de 1 000,01 $ ${refus.message}`);
  expect(signee).toBe(true);
  expect(refus.message).toContain("demandes_argent_montant_cents_check");
  await page.unrouteAll();

  const demandes = await b.client
    .from("demandes_argent")
    .select("id")
    .eq("montant_cents", 100001);
  expect(demandes.data).toEqual([]);
});

test("Une confirmation par passkey ne sert qu'une fois", async () => {
  const { page } = b;
  const motif = `Test T11 ${Date.now()}`;
  await remplirDemande(page, motif);
  const requete = page.waitForRequest("**/rpc/creer_demande_argent_vers");
  await page.getByRole("button", { name: "Signer la demande" }).click();
  await expect(page.getByText("Demande signée")).toBeVisible();

  // On rejoue la même requête avec la même confirmation
  const corps = (await requete).postDataJSON();
  const rejeu = await b.client.rpc("creer_demande_argent_vers", corps);
  console.log(`Seconde utilisation ${rejeu.error?.message ?? "acceptée"}`);
  expect(rejeu.error?.message).toBe("Signature par passkey requise.");

  const demandes = await b.client
    .from("demandes_argent")
    .select("id")
    .eq("motif", motif);
  expect(demandes.data?.length).toBe(1);
});
