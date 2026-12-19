import {
  chromium,
  expect,
  test,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import {
  clientSupabase,
  courrielTest,
  faireCheck,
  ouvrirCompte,
  ouvrirSession,
  virerAvecPasskey,
  type Session,
} from "./outils";

// Virements et demandes d'argent entre deux clients checkés, A et B.
// Envoyer de l'argent demande la passkey, annuler ou refuser ne la demande pas.
// En démonstration, un jour dure une minute et le paiement d'une demande 15 secondes.

let a: Session;
let b: Session;
let chequeA = "";
let chequeB = "";

// On calcule le solde d'un compte, ou de tous les comptes du client
async function solde(session: Session, compte?: string) {
  let requete = session.client.from("operations").select("montant_cents");
  if (compte) requete = requete.eq("compte_id", compte);
  const { data } = await requete;
  return (data ?? []).reduce((total, o) => total + o.montant_cents, 0);
}

// Le disponible est le solde moins les virements en attente
async function disponible(session: Session, compte: string) {
  const { data } = await session.client
    .from("virements")
    .select("montant_cents")
    .eq("compte_id", compte)
    .eq("statut", "en_attente");
  const reserve = (data ?? []).reduce((t, v) => t + v.montant_cents, 0);
  return (await solde(session, compte)) - reserve;
}

// On attend que le virement soit exécuté, en appelant la fonction comme les pages
async function attendreExecution(session: Session, id: string) {
  await expect
    .poll(
      async () => {
        await session.client.rpc("executer_virements_echus");
        const { data } = await session.client
          .from("virements")
          .select("statut")
          .eq("id", id)
          .single();
        return data?.statut;
      },
      { timeout: 150_000, intervals: [5_000] },
    )
    .toBe("execute");
}

// B signe une demande d'argent pour A depuis la page Amis, puis on lit son identifiant
async function demander(montant: string, motif: string) {
  await b.page.goto("/amis");
  await b.page.getByLabel("Ami", { exact: true }).selectOption(a.id);
  await b.page.getByLabel("Montant ($)").fill(montant);
  await b.page.getByLabel("Motif").fill(motif);
  await b.page.getByRole("button", { name: "Signer la demande" }).click();
  await expect(b.page.getByText("Demande signée")).toBeVisible();
  const { data } = await b.client
    .from("demandes_argent")
    .select("id")
    .eq("motif", motif)
    .single();
  return data?.id as string;
}

// La ligne d'un virement en attente sur la page Virements
const ligne = (page: Page, texte: string | RegExp) =>
  page.locator("li", { hasText: texte });

test.describe("virements et demandes", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    a = await ouvrirSession(browser);
    b = await ouvrirSession(browser);
    await faireCheck(a, b);
    const cheque = async (session: Session) => {
      const { data } = await session.client
        .from("comptes")
        .select("id")
        .eq("type", "cheque")
        .single();
      return data?.id as string;
    };
    chequeA = await cheque(a);
    chequeB = await cheque(b);
  });

  test.afterAll(async () => {
    for (const session of [a, b]) await session?.contexte.close();
  });

  test("A envoie un virement avec sa passkey puis l'annule", async () => {
    const avant = await disponible(a, chequeA);

    await a.page.goto("/virements");
    await a.page.getByLabel("Depuis le compte").selectOption(chequeA);
    await a.page.getByLabel("Bénéficiaire").selectOption(b.id);
    await a.page.getByLabel("Montant en dollars").first().fill("12,34");
    await a.page.getByRole("button", { name: "Envoyer dans 1 jour" }).click();

    const envoi = ligne(a.page, /12,34\s\$/).filter({ hasText: "Part dans" });
    await expect(envoi.getByText("En attente", { exact: true })).toBeVisible();
    expect(await disponible(a, chequeA)).toBe(avant - 1234);

    // B voit le virement arriver
    await b.page.goto("/virements");
    await expect(
      b.page.getByRole("heading", { name: "À recevoir" }),
    ).toBeVisible();
    await expect(
      ligne(b.page, "vous envoie").filter({ hasText: /12,34\s\$/ }),
    ).toBeVisible();

    // A annule sans passkey et retrouve son disponible
    await envoi.getByRole("button", { name: "Annuler le virement" }).click();
    await expect(
      ligne(a.page, /12,34\s\$/).getByText("Annulé", { exact: true }),
    ).toBeVisible();
    expect(await disponible(a, chequeA)).toBe(avant);
  });

  test("un virement part après son délai", async () => {
    test.setTimeout(240_000);
    const soldeA = await solde(a, chequeA);
    const soldeB = await solde(b, chequeB);

    const virement = await virerAvecPasskey(a, {
      compte: chequeA,
      beneficiaire: b.id,
      montant: 500,
      motif: "Test T14",
      delai: 1,
    });
    expect(virement.error).toBeNull();
    await attendreExecution(a, virement.data);

    await a.page.goto("/virements");
    await expect(
      ligne(a.page, /5,00\s\$/).getByText("Envoyé", { exact: true }),
    ).toBeVisible();
    expect(await solde(a, chequeA)).toBe(soldeA - 500);
    expect(await solde(b, chequeB)).toBe(soldeB + 500);

    // Un virement déjà parti ne s'annule plus
    const annulation = await a.client.rpc("annuler_virement", {
      id_virement: virement.data,
    });
    expect(annulation.error?.message).toBe(
      "Ce virement ne peut plus être annulé.",
    );
  });

  test("A paie une demande avec sa passkey et en refuse une autre", async () => {
    test.setTimeout(180_000);
    const totalA = await solde(a);
    const totalB = await solde(b);

    const payee = await demander("3,00", `Test T14 payée ${Date.now()}`);
    await a.page.goto(`/amis/demande?id=${payee}`);
    await a.page.getByLabel("Payer depuis le compte").selectOption(chequeA);
    await a.page.getByRole("button", { name: "Payer dans 6 heures" }).click();
    await expect(a.page.getByText(/^Payée\./)).toBeVisible();

    // Le paiement part après 15 secondes
    const { data: paiement } = await a.client
      .from("virements")
      .select("id")
      .eq("demande_id", payee)
      .single();
    await attendreExecution(a, paiement?.id);
    expect(await solde(a)).toBe(totalA - 300);
    expect(await solde(b)).toBe(totalB + 300);

    // Refuser ne demande pas la passkey et ne déplace aucun argent
    const refusee = await demander("4,00", `Test T14 refusée ${Date.now()}`);
    await a.page.goto(`/amis/demande?id=${refusee}`);
    await a.page.getByRole("button", { name: "Refuser" }).click();
    await expect(a.page.getByText("Refusée.")).toBeVisible();
    const { data: virements } = await a.client
      .from("virements")
      .select("id")
      .eq("demande_id", refusee);
    expect(virements).toEqual([]);
    expect(await solde(a)).toBe(totalA - 300);
    expect(await solde(b)).toBe(totalB + 300);
  });

  test("envoyer de l'argent sans passkey est refusé", async () => {
    // Sans confirmation, l'appel direct est refusé
    const virement = await a.client.rpc("creer_virement", {
      id_confirmation: crypto.randomUUID(),
      compte: chequeA,
      beneficiaire_virement: b.id,
      montant: 100,
      motif_virement: "",
      delai_jours: 1,
    });
    console.log(`Virement sans passkey ${virement.error?.message}`);
    expect(virement.error?.message).toBe("Signature par passkey requise.");

    const demande = await demander(
      "2,00",
      `Test T14 sans passkey ${Date.now()}`,
    );
    const paiement = await a.client.rpc("payer_demande", {
      id_confirmation: crypto.randomUUID(),
      id_demande: demande,
      compte: chequeA,
    });
    console.log(`Paiement sans passkey ${paiement.error?.message}`);
    expect(paiement.error?.message).toBe("Signature par passkey requise.");
  });

  test("une confirmation pour 12,34 $ ne permet pas d'envoyer 1 000 $", async () => {
    const { page } = a;
    // La passkey signe 12,34 $, puis on change le montant de l'appel comme un fraudeur
    await page.route("**/rpc/creer_virement", async (route) => {
      const corps = route.request().postDataJSON();
      corps.montant = 100000;
      await route.continue({ postData: JSON.stringify(corps) });
    });

    await page.goto("/virements");
    await page.getByLabel("Depuis le compte").selectOption(chequeA);
    await page.getByLabel("Bénéficiaire").selectOption(b.id);
    await page.getByLabel("Montant en dollars").first().fill("12,34");
    const reponse = page.waitForResponse("**/rpc/creer_virement");
    await page.getByRole("button", { name: "Envoyer dans 1 jour" }).click();
    const refus = await (await reponse).json();
    console.log(`Virement de 1 000 $ ${refus.message}`);
    expect(refus.message).toBe("Signature par passkey requise.");
    await page.unrouteAll();

    const { data } = await a.client
      .from("virements")
      .select("id")
      .eq("montant_cents", 100000);
    expect(data).toEqual([]);
  });

  test("B ne peut pas annuler un virement de A", async () => {
    const virement = await virerAvecPasskey(a, {
      compte: chequeA,
      beneficiaire: b.id,
      montant: 100,
      motif: "Test T14 annulation",
      delai: 30,
    });
    expect(virement.error).toBeNull();

    const annulation = await b.client.rpc("annuler_virement", {
      id_virement: virement.data,
    });
    expect(annulation.error?.message).toBe(
      "Ce virement ne peut plus être annulé.",
    );
    const { data } = await a.client
      .from("virements")
      .select("statut")
      .eq("id", virement.data)
      .single();
    expect(data?.statut).toBe("en_attente");
  });
});

// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc les comptes dans Chromium, puis le test reprend les cookies de A.
test.describe("page Virements sur téléphone", () => {
  let etatA: Awaited<ReturnType<BrowserContext["storageState"]>>;

  test.beforeAll(async () => {
    test.setTimeout(120_000);
    const navigateur = await chromium.launch();
    const ouvrir = async () => {
      const contexte = await navigateur.newContext({
        baseURL: test.info().project.use.baseURL,
      });
      const page = await contexte.newPage();
      const courriel = courrielTest();
      await ouvrirCompte(page, courriel);
      console.log(`Compte de test ouvert ${courriel}`);
      return { ...(await clientSupabase(contexte)), page, contexte };
    };
    const premier = await ouvrir();
    const second = await ouvrir();
    await faireCheck(premier, second);

    const { data: compte } = await premier.client
      .from("comptes")
      .select("id")
      .eq("type", "cheque")
      .single();
    const virement = await virerAvecPasskey(premier, {
      compte: compte?.id,
      beneficiaire: second.id,
      montant: 1234,
      motif: "Test T14 téléphone",
      delai: 7,
    });
    expect(virement.error).toBeNull();
    etatA = await premier.contexte.storageState();
    await navigateur.close();
  });

  test("un virement en attente s'affiche sur iPhone @iphone", async ({
    context,
    page,
  }) => {
    await context.addCookies(etatA.cookies);
    await page.goto("/virements");

    const envoi = ligne(page, /12,34\s\$/).filter({ hasText: "Part dans" });
    await expect(envoi.getByText("En attente", { exact: true })).toBeVisible();
    await expect(envoi.getByRole("timer")).toBeVisible();
    await expect(
      envoi.getByRole("button", { name: "Annuler le virement" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Envoyer dans 1 jour" }),
    ).toBeVisible();

    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(debordement, "défilement horizontal en pixels").toBeLessThanOrEqual(
      0,
    );
  });
});
