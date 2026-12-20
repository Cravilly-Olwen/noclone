import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { clientSupabase, courrielTest, ouvrirCompte } from "./outils";

// Chaque page principale doit se charger sans erreur ni défilement horizontal.

const pagesPubliques = ["/", "/connexion", "/inscription", "/billet-quantique"];
const pagesClient = [
  "/accueil",
  "/virements",
  "/amis",
  "/cartes",
  "/coffres",
  "/quittes",
  "/parametres/securite",
];
const largeurs = [
  { largeur: 1440, hauteur: 900 },
  { largeur: 390, hauteur: 844 },
];

// On ouvre la page en notant chaque erreur de la console
async function verifierPage(page: Page, chemin: string) {
  const erreurs: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") erreurs.push(message.text());
  });
  page.on("pageerror", (erreur) => erreurs.push(erreur.message));

  await page.goto(chemin);
  await page.waitForLoadState("load");
  // On laisse le temps aux données de l'espace client d'arriver
  await page.waitForTimeout(1500);
  expect(new URL(page.url()).pathname).toBe(chemin);

  const debordement = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(erreurs, "erreurs dans la console").toEqual([]);
  expect(debordement, "défilement horizontal en pixels").toBeLessThanOrEqual(0);
}

for (const { largeur, hauteur } of largeurs) {
  test.describe(`${largeur} px`, () => {
    test.use({ viewport: { width: largeur, height: hauteur } });

    for (const chemin of pagesPubliques) {
      // Seules les pages publiques à 390 px tournent aussi dans WebKit
      const etiquette = largeur === 390 ? " @iphone" : "";
      test(`page publique ${chemin}${etiquette}`, async ({ page }) => {
        await verifierPage(page, chemin);
      });
    }
  });
}

test.describe("espace client", () => {
  let session: Awaited<ReturnType<BrowserContext["storageState"]>>;
  let cheque = "";

  // On ouvre un seul compte de test pour toutes les pages de l'espace client
  test.beforeAll(async ({ browser }) => {
    test.setTimeout(90_000);
    const contexte = await browser.newContext();
    const page = await contexte.newPage();
    const courriel = courrielTest();
    await ouvrirCompte(page, courriel);
    console.log(`Compte de test ouvert ${courriel}`);
    session = await contexte.storageState();

    // On ajoute l'historique du compte chèques, dont l'adresse dépend du compte
    const { client } = await clientSupabase(contexte);
    const compte = await client
      .from("comptes")
      .select("id")
      .eq("type", "cheque")
      .single();
    cheque = compte.data?.id ?? "";
    await contexte.close();
  });

  for (const { largeur, hauteur } of largeurs) {
    for (const chemin of [...pagesClient, "/comptes/[id]"]) {
      test(`${largeur} px ${chemin}`, async ({ browser }) => {
        const contexte = await browser.newContext({
          storageState: session,
          viewport: { width: largeur, height: hauteur },
        });
        const page = await contexte.newPage();
        await verifierPage(page, chemin.replace("[id]", cheque));
        await contexte.close();
      });
    }
  }
});
