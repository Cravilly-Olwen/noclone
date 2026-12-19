import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import { clientSupabase, courrielTest, ouvrirCompte } from "./outils";

// L'historique d'un compte, ouvert depuis l'accueil, sur ordinateur et sur iPhone.
// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc les comptes dans Chromium, puis chaque test reprend leurs cookies de session.

type Etat = Awaited<ReturnType<BrowserContext["storageState"]>>;

let sessionA: Etat;
let sessionB: Etat;
let chequeA = "";
let soldeA = 0;

// On ouvre un compte dans un Chromium à part et on garde sa session
async function ouvrir(navigateur: Awaited<ReturnType<typeof chromium.launch>>) {
  const contexte = await navigateur.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const page = await contexte.newPage();
  const courriel = courrielTest();
  await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  return contexte;
}

test.beforeAll(async () => {
  test.setTimeout(120_000);
  const navigateur = await chromium.launch();
  const contexteA = await ouvrir(navigateur);
  const contexteB = await ouvrir(navigateur);

  // On lit le compte chèques de A et la somme de ses opérations
  const { client } = await clientSupabase(contexteA);
  const compte = await client
    .from("comptes")
    .select("id")
    .eq("type", "cheque")
    .single();
  chequeA = compte.data?.id ?? "";
  const operations = await client
    .from("operations")
    .select("montant_cents")
    .eq("compte_id", chequeA);
  soldeA = (operations.data ?? []).reduce(
    (total, o) => total + o.montant_cents,
    0,
  );

  sessionA = await contexteA.storageState();
  sessionB = await contexteB.storageState();
  await navigateur.close();
});

// On garde seulement les chiffres d'un montant affiché, en cents
const enCents = (texte: string) => Number(texte.replace(/\D/g, ""));

test("le client suit l'historique de son compte chèques @iphone", async ({
  context,
  page,
}) => {
  await context.addCookies(sessionA.cookies);

  await page.goto("/accueil");
  await page
    .getByRole("link", { name: /^Compte chèques/ })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`/comptes/${chequeA}$`));
  await expect(page.getByText("Forfait cellulaire")).toBeVisible();

  // Le solde affiché égale la somme des opérations
  const solde = await page.locator("p", { hasText: /^Solde/ }).textContent();
  expect(enCents(solde ?? "")).toBe(soldeA);

  // Le filtre Sorties retire l'entrée du solde reporté
  await expect(page.getByText("Solde reporté (démo)")).toBeVisible();
  await page.getByLabel("Sens").selectOption("sorties");
  await expect(page.getByText("Solde reporté (démo)")).toHaveCount(0);

  // La recherche ne garde que le libellé cherché
  await page.getByLabel("Sens").selectOption("tout");
  await page.getByLabel("Rechercher dans le libellé").fill("diffusion");
  await expect(page.getByText("Abonnement de diffusion")).toBeVisible();
  await expect(page.getByText("Forfait cellulaire")).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "affichée" }),
  ).toHaveText("1 opération affichée.");
});

test("un autre client ne voit pas ce compte @iphone", async ({
  context,
  page,
}) => {
  await context.addCookies(sessionB.cookies);

  await page.goto(`/comptes/${chequeA}`);
  await expect(
    page.getByRole("heading", { name: "Ce compte est introuvable" }),
  ).toBeVisible();
  await expect(page.getByText("Forfait cellulaire")).toHaveCount(0);
});
