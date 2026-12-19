import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import {
  clientSupabase,
  confirmerOperation,
  courrielTest,
  faireCheck,
  ouvrirCompte,
  ouvrirSession,
  virerAvecPasskey,
  type Session,
} from "./outils";

// Coffre à retardement entre deux clients checkés, A et B.
// Un retrait demande la passkey et s'ouvre après 3 jours, soit 3 minutes en démonstration.
// L'argent d'un coffre ne sort jamais par un transfert, un virement ou une demande payée.

const sortieRefusee =
  "L'argent d'un coffre sort seulement par une demande de retrait.";

let a: Session;
let b: Session;
let chequeA = "";
let coffre = "";

// On calcule le solde d'un compte à partir de ses opérations
async function solde(session: Session, compte: string) {
  const { data } = await session.client
    .from("operations")
    .select("montant_cents")
    .eq("compte_id", compte);
  return (data ?? []).reduce((total, o) => total + o.montant_cents, 0);
}

// On demande un retrait confirmé par la passkey, avec les détails que la page signerait
async function demanderRetrait(
  session: Session,
  compte: string,
  montant: number,
) {
  const confirmationId = await confirmerOperation(session, "ouvrir-coffre", {
    coffre: compte,
    montant_cents: montant,
  });
  return session.client.rpc("demander_retrait_coffre", {
    id_confirmation: confirmationId,
    coffre: compte,
    montant,
  });
}

// La tuile d'un coffre sur la page Coffres
const tuile = (page: Page, nom: string) =>
  page.locator("li", { has: page.getByText(nom, { exact: true }) });

// On remplit le formulaire de retrait et on confirme avec la passkey
async function retirerParLaPage(page: Page, montant: string) {
  await page.getByLabel("Coffre à ouvrir").selectOption(coffre);
  await page.getByLabel("Montant à retirer en dollars").fill(montant);
  await page.getByRole("button", { name: "Demander le retrait" }).click();
  await expect(page.getByText(/^Retrait demandé\./)).toBeVisible();
}

test.describe("coffre à retardement", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    a = await ouvrirSession(browser);
    b = await ouvrirSession(browser);
    await faireCheck(a, b);
    const { data } = await a.client
      .from("comptes")
      .select("id")
      .eq("type", "cheque")
      .single();
    chequeA = data?.id as string;
  });

  test.afterAll(async () => {
    for (const session of [a, b]) await session?.contexte.close();
  });

  test("A range de l'argent puis le retire après le délai", async () => {
    test.setTimeout(300_000);
    const { page } = a;
    await page.goto("/coffres");
    await expect(
      page.getByText("Vous n'avez pas encore de coffre."),
    ).toBeVisible();

    // A crée le coffre Impôts
    await page.getByLabel("Nom du coffre").fill("Impôts");
    await page.getByRole("button", { name: "Créer le coffre" }).click();
    await expect(tuile(page, "Impôts").getByText("Verrouillé")).toBeVisible();
    const { data } = await a.client
      .from("comptes")
      .select("id")
      .eq("type", "coffre")
      .single();
    coffre = data?.id as string;

    // A y range 100,00 $ depuis son compte chèques
    const chequeAvant = await solde(a, chequeA);
    await page.getByLabel("Depuis le compte").selectOption(chequeA);
    await page.getByLabel("Vers le coffre").selectOption(coffre);
    await page.getByLabel("Montant à ranger en dollars").fill("100,00");
    await page.getByRole("button", { name: "Ranger dans le coffre" }).click();
    await expect(tuile(page, "Impôts").getByText(/^100,00\s\$$/)).toBeVisible();
    expect(await solde(a, coffre)).toBe(10000);
    expect(await solde(a, chequeA)).toBe(chequeAvant - 10000);

    // A demande 40,00 $, voit l'alerte de l'accueil, puis annule
    await retirerParLaPage(page, "40,00");
    await expect(
      tuile(page, "Impôts").getByText("Retrait demandé"),
    ).toBeVisible();
    await expect(tuile(page, "Impôts").getByText(/S'ouvre dans/)).toBeVisible();

    await page.goto("/accueil");
    const alerte = page
      .getByRole("alert")
      .filter({ hasText: "Retrait de coffre demandé" });
    await expect(alerte).toContainText("Si ce n'est pas vous, annulez-le.");
    await expect(alerte).toContainText(/40,00\s\$/);
    await expect(
      alerte.getByRole("link", { name: "Voir mes coffres" }),
    ).toBeVisible();

    await page.goto("/coffres");
    await tuile(page, "Impôts")
      .getByRole("button", { name: "Annuler la demande" })
      .click();
    await expect(tuile(page, "Impôts").getByText("Verrouillé")).toBeVisible();
    expect(await solde(a, coffre)).toBe(10000);
    expect(await solde(a, chequeA)).toBe(chequeAvant - 10000);

    // A redemande 40,00 $, et le retrait s'ouvre 3 minutes plus tard
    await retirerParLaPage(page, "40,00");
    await expect
      .poll(
        async () => {
          await a.client.rpc("executer_virements_echus");
          return solde(a, coffre);
        },
        { timeout: 240_000, intervals: [10_000] },
      )
      .toBe(6000);
    expect(await solde(a, chequeA)).toBe(chequeAvant - 10000 + 4000);
  });

  test("l'argent d'un coffre ne sort que par un retrait", async () => {
    // Un transfert depuis le coffre
    const transfert = await a.client.rpc("transferer_entre_comptes", {
      compte_source: coffre,
      compte_destination: chequeA,
      montant: 100,
    });
    expect(transfert.error?.message).toBe(sortieRefusee);

    // Un virement depuis le coffre, pourtant confirmé par la passkey
    const virement = await virerAvecPasskey(a, {
      compte: coffre,
      beneficiaire: b.id,
      montant: 100,
      motif: "Test T16",
      delai: 1,
    });
    console.log(`Virement depuis un coffre ${virement.error?.message}`);
    expect(virement.error?.message).toBe(sortieRefusee);

    // Le paiement d'une demande depuis le coffre
    await b.page.goto("/amis");
    await b.page.getByLabel("Ami", { exact: true }).selectOption(a.id);
    await b.page.getByLabel("Montant ($)").fill("1,00");
    const motif = `Test T16 ${Date.now()}`;
    await b.page.getByLabel("Motif").fill(motif);
    await b.page.getByRole("button", { name: "Signer la demande" }).click();
    await expect(b.page.getByText("Demande signée")).toBeVisible();
    const { data: demande } = await b.client
      .from("demandes_argent")
      .select("id")
      .eq("motif", motif)
      .single();
    const paiement = await a.client.rpc("payer_demande", {
      id_confirmation: await confirmerOperation(a, "payer-demande", {
        demande: demande?.id,
        compte: coffre,
      }),
      id_demande: demande?.id,
      compte: coffre,
    });
    console.log(`Paiement depuis un coffre ${paiement.error?.message}`);
    expect(paiement.error?.message).toBe(sortieRefusee);
    expect(await solde(a, coffre)).toBe(6000);
  });

  test("un coffre ne porte pas de carte", async () => {
    const carte = await a.client.rpc("ajouter_carte", {
      id_confirmation: await confirmerOperation(a, "ajouter-carte", {}),
      compte: coffre,
      couleur_carte: "emerald",
      surnom_carte: "Test T16",
    });
    console.log(`Carte sur un coffre ${carte.error?.message}`);
    expect(carte.error?.message).toBe("Un coffre ne porte pas de carte.");

    const { data } = await a.client
      .from("cartes")
      .select("id")
      .eq("compte_id", coffre);
    expect(data).toEqual([]);
  });

  test("un retrait demande la passkey et tient dans le solde", async () => {
    // Sans confirmation
    const sansPasskey = await a.client.rpc("demander_retrait_coffre", {
      id_confirmation: crypto.randomUUID(),
      coffre,
      montant: 1000,
    });
    expect(sansPasskey.error?.message).toBe("Signature par passkey requise.");

    // On range 1 000,00 $ de plus, pour que seul le montant signé puisse bloquer
    const range = await a.client.rpc("transferer_entre_comptes", {
      compte_source: chequeA,
      compte_destination: coffre,
      montant: 100000,
    });
    expect(range.error).toBeNull();

    // Signé pour 10,00 $, envoyé pour 1 000,00 $
    const falsifie = await a.client.rpc("demander_retrait_coffre", {
      id_confirmation: await confirmerOperation(a, "ouvrir-coffre", {
        coffre,
        montant_cents: 1000,
      }),
      coffre,
      montant: 100000,
    });
    console.log(`Retrait falsifié ${falsifie.error?.message}`);
    expect(falsifie.error?.message).toBe("Signature par passkey requise.");

    // Plus grand que le solde, même correctement signé
    const tropGrand = await demanderRetrait(a, coffre, 106001);
    expect(tropGrand.error?.message).toBe("Solde du coffre insuffisant.");

    const { data } = await a.client
      .from("retraits_coffre")
      .select("id")
      .eq("statut", "en_attente");
    expect(data).toEqual([]);
  });

  test("B ne lit ni n'annule les retraits de A", async () => {
    const retrait = await demanderRetrait(a, coffre, 1000);
    expect(retrait.error).toBeNull();

    const { data } = await b.client.from("retraits_coffre").select("id");
    expect(data).toEqual([]);

    const annulation = await b.client.rpc("annuler_retrait_coffre", {
      id_retrait: retrait.data,
    });
    expect(annulation.error?.message).toBe(
      "Ce retrait ne peut plus être annulé.",
    );

    // A annule sa propre demande sans passkey
    const parA = await a.client.rpc("annuler_retrait_coffre", {
      id_retrait: retrait.data,
    });
    expect(parA.error).toBeNull();
  });

  test("un client ne crée un coffre que par la fonction, 5 au plus", async () => {
    const insertion = await a.client
      .from("comptes")
      .insert({ client_id: a.id, type: "coffre", nom: "Direct" });
    console.log(`Insertion directe ${insertion.error?.message}`);
    expect(insertion.error).not.toBeNull();

    const vide = await a.client.rpc("creer_coffre", { nom_coffre: "   " });
    expect(vide.error?.message).toBe(
      "Le nom du coffre doit compter de 1 à 30 caractères.",
    );

    for (const nom of ["Voyage", "Auto", "Maison", "Études"]) {
      const cree = await a.client.rpc("creer_coffre", { nom_coffre: nom });
      expect(cree.error).toBeNull();
    }
    const sixieme = await a.client.rpc("creer_coffre", { nom_coffre: "Six" });
    expect(sixieme.error?.message).toBe(
      "Vous avez déjà 5 coffres, le maximum.",
    );

    const { data } = await a.client
      .from("comptes")
      .select("id")
      .eq("type", "coffre");
    expect(data?.length).toBe(5);
  });
});

// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc le compte dans Chromium, puis le test reprend ses cookies.
test.describe("page Coffres sur téléphone", () => {
  let etat: Awaited<ReturnType<BrowserContext["storageState"]>>;

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    const navigateur = await chromium.launch();
    const contexte = await navigateur.newContext({
      baseURL: test.info().project.use.baseURL,
    });
    const page = await contexte.newPage();
    const courriel = courrielTest();
    await ouvrirCompte(page, courriel);
    console.log(`Compte de test ouvert ${courriel}`);
    const session = { ...(await clientSupabase(contexte)), page, contexte };

    const { data: cheque } = await session.client
      .from("comptes")
      .select("id")
      .eq("type", "cheque")
      .single();
    const { data: nouveau } = await session.client.rpc("creer_coffre", {
      nom_coffre: "Vacances",
    });
    const range = await session.client.rpc("transferer_entre_comptes", {
      compte_source: cheque?.id,
      compte_destination: nouveau,
      montant: 5000,
    });
    expect(range.error).toBeNull();
    const retrait = await demanderRetrait(session, nouveau, 2000);
    expect(retrait.error).toBeNull();

    etat = await contexte.storageState();
    await navigateur.close();
  });

  test("un retrait en attente s'affiche sur iPhone @iphone", async ({
    context,
    page,
  }) => {
    await context.addCookies(etat.cookies);
    await page.goto("/coffres");

    const vacances = tuile(page, "Vacances");
    await expect(vacances.getByText("Retrait demandé")).toBeVisible();
    await expect(vacances.getByText(/S'ouvre dans/)).toBeVisible();
    await expect(vacances.getByRole("timer")).toBeVisible();
    await expect(
      vacances.getByRole("button", { name: "Annuler la demande" }),
    ).toBeVisible();

    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(debordement, "défilement horizontal en pixels").toBeLessThanOrEqual(
      0,
    );
  });
});
