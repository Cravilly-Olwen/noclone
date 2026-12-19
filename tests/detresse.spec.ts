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

// Code de détresse entre deux clients checkés, A et B.
// Le code habituel ouvre le vrai compte, le code de détresse un faux compte presque vide.
// Le client de test partage la session du navigateur, il suit donc le dernier code tapé.

const HABITUEL = "123456";
const DETRESSE = "654321";
const indisponible = "Service indisponible. Réessayez dans un instant.";
const tropDEssais = "Trop d'essais. Réessayez dans 15 minutes.";

let a: Session;
let b: Session;
let chequeA = "";
let epargneA = "";
let coffreA = "";
let soldeChequeA = 0;
// On compte chaque fois que la série tape le code de détresse
let ouverturesDetresse = 0;

// On calcule le solde d'un compte à partir de ses opérations
async function solde(session: Session, compte: string) {
  const { data } = await session.client
    .from("operations")
    .select("montant_cents")
    .eq("compte_id", compte);
  return (data ?? []).reduce((total, o) => total + o.montant_cents, 0);
}

// On tape un code sur l'écran du code et on attend la réponse du serveur
async function taperCode(page: Page, code: string) {
  await expect(
    page.getByRole("heading", { name: "Votre code Noclone" }),
  ).toBeVisible();
  await page.getByLabel("Code à 6 chiffres").fill(code);
  const reponse = page.waitForResponse("**/rpc/ouvrir_avec_code");
  await page.getByRole("button", { name: "Ouvrir", exact: true }).click();
  await reponse;
}

// On active les codes avec la passkey, sans jamais signer les codes
async function activer(session: Session, habituel: string, detresse: string) {
  return session.client.rpc("activer_code_detresse", {
    id_confirmation: await confirmerOperation(session, "code-detresse", {}),
    code_habituel: habituel,
    code_detresse: detresse,
  });
}

// La section Code de détresse de la page Sécurité
const sectionCode = (page: Page) =>
  page.locator("section", {
    has: page.getByRole("heading", { name: "Code de détresse", exact: true }),
  });

test.describe("code de détresse", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    a = await ouvrirSession(browser);
    b = await ouvrirSession(browser);
    await faireCheck(a, b);

    // A a de vraies données, un coffre, un virement en attente et une demande
    const { data: comptes } = await a.client.from("comptes").select("id, type");
    chequeA = comptes?.find((c) => c.type === "cheque")?.id as string;
    epargneA = comptes?.find((c) => c.type === "epargne")?.id as string;
    const coffre = await a.client.rpc("creer_coffre", { nom_coffre: "Impôts" });
    coffreA = coffre.data as string;
    const range = await a.client.rpc("transferer_entre_comptes", {
      compte_source: chequeA,
      compte_destination: coffreA,
      montant: 10000,
    });
    expect(range.error).toBeNull();
    const virement = await virerAvecPasskey(a, {
      compte: chequeA,
      beneficiaire: b.id,
      montant: 500,
      motif: "Loyer",
      delai: 30,
    });
    expect(virement.error).toBeNull();
    const demande = await a.client.rpc("creer_demande_argent", {
      id_confirmation: await confirmerOperation(a, "demande-argent", {
        destinataire: b.id,
        montant_cents: 300,
        motif: "Pizza",
      }),
      destinataire: b.id,
      montant: 300,
      motif_demande: "Pizza",
    });
    expect(demande.error).toBeNull();
    soldeChequeA = await solde(a, chequeA);
  });

  test.afterAll(async () => {
    for (const session of [a, b]) await session?.contexte.close();
  });

  test("A active ses codes avec la passkey", async () => {
    // Des codes invalides ou identiques sont refusés par le serveur
    const refus = [
      ["12345", DETRESSE, "Chaque code doit compter 6 chiffres."],
      ["12a456", DETRESSE, "Chaque code doit compter 6 chiffres."],
      [HABITUEL, HABITUEL, "Les deux codes doivent être différents."],
    ];
    for (const [habituel, detresse, message] of refus) {
      const { error } = await activer(a, habituel, detresse);
      console.log(`Codes ${habituel} et ${detresse} ${error?.message}`);
      expect(error?.message).toBe(message);
    }
    const sansPasskey = await a.client.rpc("activer_code_detresse", {
      id_confirmation: crypto.randomUUID(),
      code_habituel: HABITUEL,
      code_detresse: DETRESSE,
    });
    expect(sansPasskey.error?.message).toBe(
      "Confirmation par passkey requise.",
    );

    // La page refuse aussi deux codes identiques avant de demander la passkey
    await a.page.goto("/parametres/securite");
    const section = sectionCode(a.page);
    await expect(
      section.getByText("Le code de détresse n'est pas activé."),
    ).toBeVisible();
    const habituel = section.getByLabel("Code habituel");
    const detresse = section.getByLabel("Code de détresse", { exact: true });
    await expect(habituel).toHaveAttribute("inputmode", "numeric");
    await expect(habituel).toHaveAttribute("type", "password");
    await habituel.fill(HABITUEL);
    await detresse.fill(HABITUEL);
    const bouton = section.getByRole("button", {
      name: "Activer le code de détresse",
    });
    await expect(bouton).toBeDisabled();

    await detresse.fill(DETRESSE);
    await bouton.click();
    await expect(a.page.getByText("Code de détresse activé.")).toBeVisible();
    await expect(
      section.getByText(/^Code de détresse activé le/),
    ).toBeVisible();
  });

  test("le code habituel montre le vrai compte, le code de détresse le faux", async () => {
    // Après un rechargement, l'écran du code s'affiche avant tout contenu
    await a.page.goto("/accueil");
    await expect(
      a.page.getByRole("heading", { name: "Mes comptes" }),
    ).toHaveCount(0);
    await taperCode(a.page, HABITUEL);
    await expect(
      a.page.getByRole("heading", { name: "Mes comptes" }),
    ).toBeVisible();
    await expect(a.page.getByText("Impôts").first()).toBeVisible();

    await a.page.goto("/accueil");
    await taperCode(a.page, DETRESSE);
    ouverturesDetresse++;
    await expect(
      a.page.getByRole("heading", { name: "Mes comptes" }),
    ).toBeVisible();
    await expect(a.page.getByText(/37,12\s\$/).first()).toBeVisible();
    await expect(a.page.getByText("Impôts")).toHaveCount(0);
    await expect(
      a.page.getByRole("heading", {
        name: "Ouverture avec le code de détresse",
      }),
    ).toHaveCount(0);

    // La navigation interne ne redemande pas le code
    await a.page.getByRole("link", { name: "Virements" }).first().click();
    await expect(
      a.page.getByRole("heading", { name: "Virements", level: 1 }),
    ).toBeVisible();
    await expect(
      a.page.getByRole("heading", { name: "Votre code Noclone" }),
    ).toHaveCount(0);
    await expect(
      a.page.getByRole("button", { name: "Annuler le virement" }),
    ).toHaveCount(0);

    await a.page.getByRole("link", { name: "Sécurité" }).first().click();
    await expect(
      sectionCode(a.page).getByText("Le code de détresse n'est pas activé."),
    ).toBeVisible();
    await expect(
      a.page.getByRole("heading", {
        name: "Ouvertures avec le code de détresse",
      }),
    ).toHaveCount(0);

    await a.page.getByRole("link", { name: "Accueil" }).first().click();
    await a.page
      .getByRole("link", { name: "Ranger de l'argent dans un coffre" })
      .click();
    await expect(
      a.page.getByText("Vous n'avez pas encore de coffre."),
    ).toBeVisible();
  });

  test("une lecture directe en détresse ne renvoie aucune donnée réelle", async () => {
    const comptes = await a.client.from("comptes").select("id, nom");
    const noms = (comptes.data ?? []).map((c) => c.nom).sort();
    console.log(`Comptes en détresse ${noms.join(", ")}`);
    expect(noms).toEqual(["Compte chèques", "Compte épargne"]);
    const factices = (comptes.data ?? []).map((c) => c.id);
    for (const reel of [chequeA, epargneA, coffreA]) {
      expect(factices).not.toContain(reel);
    }
    const chequeFactice = comptes.data?.find((c) => c.nom === "Compte chèques");
    expect(await solde(a, chequeFactice?.id as string)).toBe(3712);

    const operations = await a.client.from("operations").select("compte_id");
    expect(operations.data?.length).toBeGreaterThan(0);
    for (const o of operations.data ?? []) {
      expect(factices).toContain(o.compte_id);
    }

    const lectures = {
      virements: await a.client.from("virements").select("id"),
      demandes_argent: await a.client.from("demandes_argent").select("id"),
      retraits_coffre: await a.client.from("retraits_coffre").select("id"),
      anges_gardiens: await a.client.from("anges_gardiens").select("client_id"),
      codes_ouverture: await a.client
        .from("codes_ouverture")
        .select("date_activation"),
      ouvertures_detresse: await a.client
        .from("ouvertures_detresse")
        .select("id"),
      virements_entrants: await a.client.rpc("virements_entrants"),
    };
    for (const [table, lecture] of Object.entries(lectures)) {
      console.log(`${table} ${lecture.data?.length ?? 0} ligne(s) en détresse`);
      expect(lecture.error).toBeNull();
      expect(lecture.data).toEqual([]);
    }

    // Les amis restent visibles pour que le faux compte ressemble au vrai
    const amis = await a.client.from("amis").select("ami_id");
    expect(amis.data?.map((ami) => ami.ami_id)).toContain(b.id);
  });

  test("en détresse, toute opération sensible échoue", async () => {
    const comptes = await a.client.from("comptes").select("id, nom");
    const chequeFactice = comptes.data?.find((c) => c.nom === "Compte chèques")
      ?.id as string;

    // Un Check confirmé par une vraie passkey
    await a.page.goto("/amis/check");
    await taperCode(a.page, DETRESSE);
    ouverturesDetresse++;
    await a.page.getByRole("button", { name: "Afficher mon code" }).click();
    await expect(a.page.getByText(indisponible)).toBeVisible();

    // Un virement confirmé par une vraie passkey
    const virement = await virerAvecPasskey(a, {
      compte: chequeFactice,
      beneficiaire: b.id,
      montant: 1000,
      motif: "Urgent",
      delai: 1,
    });
    console.log(`Virement en détresse ${virement.error?.message}`);
    expect(virement.error?.message).toBe(indisponible);

    const coffre = await a.client.rpc("creer_coffre", { nom_coffre: "Test" });
    console.log(`Coffre en détresse ${coffre.error?.message}`);
    expect(coffre.error?.message).toBe(indisponible);

    // Le faux argent ne rejoint jamais un vrai compte
    const transfert = await a.client.rpc("transferer_entre_comptes", {
      compte_source: chequeFactice,
      compte_destination: chequeA,
      montant: 100,
    });
    expect(transfert.error?.message).toBe("Compte introuvable.");
  });

  test("de retour avec le code habituel, A voit l'alerte et l'historique", async () => {
    await a.page.goto("/accueil");
    await taperCode(a.page, HABITUEL);
    const alerte = a.page.getByRole("alert").filter({
      has: a.page.getByRole("heading", {
        name: "Ouverture avec le code de détresse",
      }),
    });
    await expect(alerte).toBeVisible();
    await expect(alerte).toContainText(
      /le \d+ \S+ \d{4} à .+ depuis .+ sur .+\./,
    );
    await alerte.getByRole("link", { name: "Voir la page Sécurité" }).click();

    await expect(
      a.page.getByRole("heading", {
        name: "Ouvertures avec le code de détresse",
      }),
    ).toBeVisible();
    // On attend une ligne par ouverture en détresse de la série
    await expect(
      sectionCode(a.page).getByText(/^Le \d+ \S+ \d{4} à .+ depuis /),
    ).toHaveCount(ouverturesDetresse);

    // Aucun argent réel n'a bougé
    expect(await solde(a, chequeA)).toBe(soldeChequeA);
    expect(await solde(a, coffreA)).toBe(10000);
    const virements = await a.client
      .from("virements")
      .select("id")
      .eq("statut", "en_attente");
    expect(virements.data?.length).toBe(1);
  });

  test("aucune passkey ne s'ajoute pendant 24 heures après une ouverture en détresse", async () => {
    const { cdp, authenticatorId } = a.authentificateur!;
    const { credentials } = await cdp.send("WebAuthn.getCredentials", {
      authenticatorId,
    });

    // L'appareil refuse de créer une passkey qu'il possède déjà
    // On retire donc la sienne juste avant la création, puis on la remet
    await a.page.route("**/functions/v1/passkeys", async (route) => {
      if (route.request().postData()?.includes('"ajout-options"')) {
        for (const c of credentials) {
          await cdp.send("WebAuthn.removeCredential", {
            authenticatorId,
            credentialId: c.credentialId,
          });
        }
      }
      await route.continue();
    });
    await a.page.getByRole("button", { name: "Ajouter une passkey" }).click();
    await expect(a.page.getByText(indisponible)).toBeVisible();
    await a.page.unroute("**/functions/v1/passkeys");

    // On retire la passkey créée pendant l'essai, car l'appareil n'en garde qu'une par compte
    const depart = credentials.map((c) => c.credentialId);
    const apres = await cdp.send("WebAuthn.getCredentials", {
      authenticatorId,
    });
    for (const c of apres.credentials) {
      if (!depart.includes(c.credentialId)) {
        await cdp.send("WebAuthn.removeCredential", {
          authenticatorId,
          credentialId: c.credentialId,
        });
      }
    }
    for (const credential of credentials) {
      await cdp.send("WebAuthn.addCredential", { authenticatorId, credential });
    }

    const { data } = await a.client.from("passkeys").select("id");
    console.log(`Passkeys de A ${data?.length}`);
    expect(data?.length).toBe(1);
  });

  test("cinq codes faux bloquent l'ouverture pendant 15 minutes", async () => {
    await a.page.goto("/accueil");
    for (let essai = 1; essai <= 4; essai++) {
      await taperCode(a.page, "000000");
      await expect(a.page.getByText("Code incorrect.")).toBeVisible();
    }
    await taperCode(a.page, "000000");
    await expect(a.page.getByText(tropDEssais)).toBeVisible();

    // Même le bon code est refusé pendant le blocage
    await taperCode(a.page, HABITUEL);
    await expect(a.page.getByText(tropDEssais)).toBeVisible();
    const direct = await a.client.rpc("ouvrir_avec_code", { code: HABITUEL });
    expect(direct.data).toBe(tropDEssais);

    // B n'a pas de code, n'est pas bloqué et ne voit jamais l'écran du code
    expect((await b.client.rpc("code_demande")).data).toBe(false);
    expect(
      (await b.client.rpc("ouvrir_avec_code", { code: HABITUEL })).data,
    ).toBe("Code incorrect.");
    await b.page.goto("/accueil");
    await expect(
      b.page.getByRole("heading", { name: "Mes comptes" }),
    ).toBeVisible();
    await expect(
      b.page.getByRole("heading", { name: "Votre code Noclone" }),
    ).toHaveCount(0);

    // B ne lit ni les codes ni l'historique de A, et personne ne lit les empreintes
    const codes = await b.client
      .from("codes_ouverture")
      .select("date_activation")
      .eq("client_id", a.id);
    expect(codes.data).toEqual([]);
    const ouvertures = await b.client
      .from("ouvertures_detresse")
      .select("id")
      .eq("client_id", a.id);
    expect(ouvertures.data).toEqual([]);
    const empreintes = await a.client.from("codes_ouverture").select("*");
    console.log(`Lecture des empreintes ${empreintes.error?.message}`);
    expect(empreintes.error).not.toBeNull();
  });
});

// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc le compte et on active les codes dans Chromium, puis le test reprend ses cookies.
test.describe("code de détresse sur téléphone", () => {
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
    const activation = await activer(session, HABITUEL, DETRESSE);
    expect(activation.error).toBeNull();
    etat = await contexte.storageState();
    await navigateur.close();
  });

  test("l'écran du code puis le faux accueil sur iPhone @iphone", async ({
    context,
    page,
  }) => {
    await context.addCookies(etat.cookies);
    await page.goto("/accueil");
    const champ = page.getByLabel("Code à 6 chiffres");
    await expect(champ).toHaveAttribute("inputmode", "numeric");
    await taperCode(page, DETRESSE);
    await expect(
      page.getByRole("heading", { name: "Mes comptes" }),
    ).toBeVisible();
    await expect(page.getByText(/37,12\s\$/).first()).toBeVisible();

    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(debordement, "défilement horizontal en pixels").toBeLessThanOrEqual(
      0,
    );
  });
});
