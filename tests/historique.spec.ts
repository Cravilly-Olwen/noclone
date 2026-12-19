import { chromium, expect, test, type BrowserContext } from "@playwright/test";
import {
  clientSupabase,
  courrielTest,
  faireCheck,
  ouvrirCompte,
  type Session,
} from "./outils";

// L'historique d'un compte, ouvert depuis l'accueil, sur ordinateur et sur iPhone.
// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc les comptes dans Chromium, puis chaque test reprend leurs cookies de session.
// A envoie un virement à C, un ami checké, pour remplir la section À venir.

type Etat = Awaited<ReturnType<BrowserContext["storageState"]>>;

let sessionA: Etat;
let sessionB: Etat;
let chequeA = "";
let epargneA = "";
let soldeA = 0;
let nomC = "";

// On ouvre un compte dans un Chromium à part et on garde sa session
async function ouvrir(
  navigateur: Awaited<ReturnType<typeof chromium.launch>>,
): Promise<Session> {
  const contexte = await navigateur.newContext({
    baseURL: test.info().project.use.baseURL,
  });
  const page = await contexte.newPage();
  const courriel = courrielTest();
  await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  return { ...(await clientSupabase(contexte)), page, contexte };
}

test.beforeAll(async () => {
  test.setTimeout(180_000);
  const navigateur = await chromium.launch();
  const a = await ouvrir(navigateur);
  const b = await ouvrir(navigateur);
  const c = await ouvrir(navigateur);
  await faireCheck(a, c);

  // On lit les deux comptes de A et la somme des opérations du compte chèques
  const { client } = a;
  const comptes = await client.from("comptes").select("id, type");
  chequeA = comptes.data?.find((compte) => compte.type === "cheque")?.id ?? "";
  epargneA =
    comptes.data?.find((compte) => compte.type === "epargne")?.id ?? "";
  const operations = await client
    .from("operations")
    .select("montant_cents")
    .eq("compte_id", chequeA);
  soldeA = (operations.data ?? []).reduce(
    (total, o) => total + o.montant_cents,
    0,
  );

  // A vire 12,34 $ à C depuis son compte chèques, avec un délai de 3 jours
  const virement = await client.rpc("creer_virement", {
    compte: chequeA,
    beneficiaire_virement: c.id,
    montant: 1234,
    motif_virement: "Test T13",
    delai_jours: 3,
  });
  expect(virement.error).toBeNull();
  const fiche = await client
    .from("clients")
    .select("prenom, nom")
    .eq("id", c.id)
    .single();
  nomC = `${fiche.data?.prenom} ${fiche.data?.nom}`;

  sessionA = await a.contexte.storageState();
  sessionB = await b.contexte.storageState();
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

test("le virement à venir n'apparaît que sur le compte qui l'envoie @iphone", async ({
  context,
  page,
}) => {
  await context.addCookies(sessionA.cookies);
  const aVenir = page.getByRole("region", { name: "À venir" });

  await page.goto(`/comptes/${chequeA}`);
  await expect(aVenir).toBeVisible();
  await expect(aVenir.getByText(nomC)).toBeVisible();
  await expect(aVenir.getByText(/12,34\s\$/)).toBeVisible();
  await expect(aVenir.getByText("En attente", { exact: true })).toBeVisible();
  await expect(aVenir.getByText(/Part dans/)).toBeVisible();

  await page.goto(`/comptes/${epargneA}`);
  await expect(page.getByRole("heading", { name: "Historique" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "À venir" })).toHaveCount(0);
  await expect(page.getByText(nomC)).toHaveCount(0);
});
