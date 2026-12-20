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
  type Session,
} from "./outils";

// Quittes entre deux clients checkés, A et B, et un client C qui n'est l'ami de personne.
// Une dépense ne compte qu'une fois validée par la passkey de la personne qui doit.
// En démonstration, le virement de règlement part après une minute.

const HABITUEL = "123456";
const DETRESSE = "654321";
const indisponible = "Service indisponible. Réessayez dans un instant.";
const signatureRequise = "Signature par passkey requise.";
const pasDeValidation = "Cette dépense ne peut pas être validée.";

let a: Session;
let b: Session;
let c: Session;
let chequeB = "";

async function compteCheque(session: Session) {
  const { data } = await session.client
    .from("comptes")
    .select("id")
    .eq("type", "cheque")
    .single();
  return data?.id as string;
}

// On inscrit une dépense par un appel direct
async function inscrire(
  session: Session,
  debiteur: string,
  montant: number,
  motif: string,
) {
  return session.client.rpc("inscrire_dette", { debiteur, montant, motif });
}

// On valide une dépense avec la passkey, avec les détails que la page signerait
async function valider(session: Session, dette: string, montant: number) {
  return session.client.rpc("valider_dette", {
    id_confirmation: await confirmerOperation(session, "valider-dette", {
      dette,
      montant_cents: montant,
    }),
    id_dette: dette,
  });
}

// On inscrit une dépense depuis la page Quittes
async function inscrireSurLaPage(
  session: Session,
  ami: Session,
  montant: string,
  motif: string,
) {
  const { page } = session;
  await page.goto("/quittes");
  await page.getByLabel("Ami qui vous doit").selectOption(ami.id);
  await page.getByLabel("Montant en dollars").fill(montant);
  await page.getByLabel("Motif").fill(motif);
  await page.getByRole("button", { name: "Envoyer pour validation" }).click();
  await expect(page.getByText(/^Dépense envoyée à/)).toBeVisible();
}

// On valide la seule dépense en attente depuis la page Quittes
async function validerSurLaPage(session: Session, motif: string) {
  const { page } = session;
  await page.goto("/quittes");
  await expect(section(page, "À valider").getByText(motif)).toBeVisible();
  await page.getByRole("button", { name: "Valider avec ma passkey" }).click();
  await expect(page.getByText("Dépense validée.")).toBeVisible();
}

const section = (page: Page, titre: string) =>
  page.locator("section", {
    has: page.getByRole("heading", { name: titre, exact: true }),
  });

// On vérifie l'état écrit sur chaque dépense de l'historique
async function verifierEtats(page: Page, motifs: string[], etat: string) {
  for (const motif of motifs) {
    await expect(
      section(page, "Historique")
        .locator("li", { hasText: motif })
        .getByText(etat, { exact: true }),
    ).toBeVisible();
  }
}

test.describe("Quittes", () => {
  test.describe.configure({ mode: "serial" });

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    a = await ouvrirSession(browser);
    b = await ouvrirSession(browser);
    c = await ouvrirSession(browser);
    await faireCheck(a, b);
    chequeB = await compteCheque(b);
  });

  test.afterAll(async () => {
    for (const session of [a, b, c]) await session?.contexte.close();
  });

  test("A et B notent leurs dépenses et ne règlent que la différence", async () => {
    test.setTimeout(240_000);

    // La page s'ouvre depuis l'accueil et depuis la page Amis
    await a.page.goto("/accueil");
    await a.page.getByRole("link", { name: "Partager une dépense" }).click();
    await expect(
      a.page.getByRole("heading", { name: "Quittes", level: 1 }),
    ).toBeVisible();
    await expect(a.page.getByText("Vous êtes quittes")).toBeVisible();
    await a.page.goto("/amis");
    await a.page
      .getByRole("link", { name: "Partager une dépense avec Quittes" })
      .click();
    await expect(a.page).toHaveURL(/\/quittes$/);

    // B doit 12,50 $ à A, mais seulement après sa validation
    await inscrireSurLaPage(a, b, "12,50", "Pizza");
    await verifierEtats(a.page, ["Pizza"], "Proposée");
    await expect(a.page.getByText("Vous êtes quittes")).toBeVisible();
    await validerSurLaPage(b, "Pizza");
    await expect(b.page.getByText(/^Vous devez 12,50\s\$ à/)).toBeVisible();
    await a.page.goto("/quittes");
    await expect(a.page.getByText(/vous doit 12,50\s\$$/)).toBeVisible();

    // A doit 5,00 $ à B, la différence tombe à 7,50 $
    await inscrireSurLaPage(b, a, "5,00", "Taxi");
    await validerSurLaPage(a, "Taxi");
    await expect(a.page.getByText(/vous doit 7,50\s\$$/)).toBeVisible();
    await expect(
      a.page.getByRole("button", { name: "Payer maintenant" }),
    ).toHaveCount(0);

    // B paie la différence avec sa passkey
    await b.page.goto("/quittes");
    await expect(b.page.getByText(/^Vous devez 7,50\s\$ à/)).toBeVisible();
    await b.page.getByRole("button", { name: "Payer maintenant" }).click();
    await expect(
      b.page.getByText(/^Règlement de 7,50\s\$ demandé/),
    ).toBeVisible();
    await verifierEtats(b.page, ["Pizza", "Taxi"], "En cours de règlement");
    const { data: virements } = await b.client
      .from("virements")
      .select("montant_cents, motif, statut, beneficiaire_id");
    expect(virements).toEqual([
      {
        montant_cents: 750,
        motif: "Quittes",
        statut: "en_attente",
        beneficiaire_id: a.id,
      },
    ]);

    // Après une minute, les deux pages se mettent à jour seules
    await a.page.goto("/quittes");
    for (const { page } of [a, b]) {
      await expect(page.getByText("Vous êtes quittes")).toBeVisible({
        timeout: 150_000,
      });
      await verifierEtats(page, ["Pizza", "Taxi"], "Réglée");
    }
  });

  test("si B annule le virement, les dépenses redeviennent dues", async () => {
    test.setTimeout(120_000);
    await inscrireSurLaPage(a, b, "8,00", "Cinéma");
    await validerSurLaPage(b, "Cinéma");
    await b.page.getByRole("button", { name: "Payer maintenant" }).click();
    await verifierEtats(b.page, ["Cinéma"], "En cours de règlement");

    await b.page.goto("/virements");
    await b.page.getByRole("button", { name: "Annuler le virement" }).click();
    await expect(
      b.page.getByRole("button", { name: "Annuler le virement" }),
    ).toHaveCount(0);

    await b.page.goto("/quittes");
    await expect(b.page.getByText(/^Vous devez 8,00\s\$ à/)).toBeVisible();
    await verifierEtats(b.page, ["Cinéma"], "Validée");
    await verifierEtats(b.page, ["Pizza", "Taxi"], "Réglée");
    await a.page.goto("/quittes");
    await expect(a.page.getByText(/vous doit 8,00\s\$$/)).toBeVisible();
  });

  test("seul le débiteur valide ou refuse, et valider demande la passkey", async () => {
    const { data: dette, error } = await inscrire(a, b.id, 300, "Café");
    expect(error).toBeNull();

    const sansPasskey = await b.client.rpc("valider_dette", {
      id_confirmation: crypto.randomUUID(),
      id_dette: dette,
    });
    console.log(`Validation sans passkey ${sansPasskey.error?.message}`);
    expect(sansPasskey.error?.message).toBe(signatureRequise);

    // Une signature pour un autre montant ne sert pas
    const autreMontant = await valider(b, dette, 100);
    expect(autreMontant.error?.message).toBe(signatureRequise);

    const parCreancier = await valider(a, dette, 300);
    console.log(`Validation par le créancier ${parCreancier.error?.message}`);
    expect(parCreancier.error?.message).toBe(pasDeValidation);

    // B refuse sans passkey, et la dépense ne peut plus être validée
    await b.page.goto("/quittes");
    await b.page.getByRole("button", { name: "Refuser" }).click();
    await expect(b.page.getByText("Dépense refusée.")).toBeVisible();
    await verifierEtats(b.page, ["Café"], "Refusée");
    const apresRefus = await valider(b, dette, 300);
    expect(apresRefus.error?.message).toBe(pasDeValidation);
  });

  test("une dépense invalide est refusée", async () => {
    const montantInvalide =
      "Le montant doit être compris entre 0,01 $ et 1 000 $.";
    const nonAmi = "Vous ne pouvez partager une dépense qu'avec un ami checké.";
    const refus: [string, number, string, string][] = [
      [c.id, 100, "Non-ami", nonAmi],
      [a.id, 100, "Soi-même", "Vous ne pouvez pas vous devoir de l'argent."],
      [b.id, 100001, "Plus de 1 000 $", montantInvalide],
      [b.id, 0, "Zéro", montantInvalide],
      [b.id, 100, "  ", "Le motif doit compter de 1 à 100 caractères."],
    ];
    for (const [debiteur, montant, motif, message] of refus) {
      const { error } = await inscrire(a, debiteur, montant, motif);
      console.log(`Dépense « ${motif} » ${error?.message}`);
      expect(error?.message).toBe(message);
    }

    // On ne peut pas non plus écrire directement dans la table
    const directe = await a.client.from("dettes").insert({
      creancier_id: a.id,
      debiteur_id: b.id,
      montant_cents: 100,
      motif: "Écriture directe",
    });
    expect(directe.error).not.toBeNull();
  });

  test("un règlement ne vaut que pour le montant dû", async () => {
    // B doit 8,00 $ à A et signe un virement d'un autre montant
    const reglement = await b.client.rpc("regler_quittes", {
      id_confirmation: await confirmerOperation(b, "envoyer-virement", {
        compte: chequeB,
        beneficiaire: a.id,
        montant_cents: 100,
        motif: "Quittes",
        delai_jours: 1,
      }),
      ami: a.id,
      compte: chequeB,
    });
    console.log(`Règlement d'un autre montant ${reglement.error?.message}`);
    expect(reglement.error?.message).toBe(signatureRequise);

    // A ne doit rien, il n'a donc rien à régler
    const creancier = await a.client.rpc("regler_quittes", {
      id_confirmation: crypto.randomUUID(),
      ami: b.id,
      compte: await compteCheque(a),
    });
    expect(creancier.error?.message).toBe("Vous ne devez rien à cet ami.");

    const { data } = await b.client
      .from("virements")
      .select("id")
      .eq("statut", "en_attente");
    expect(data).toEqual([]);
  });

  test("C ne lit pas les dépenses entre A et B", async () => {
    const lignesB = await b.client.from("dettes").select("id");
    expect(lignesB.data?.length).toBeGreaterThan(0);

    const directes = await c.client.from("dettes").select("id");
    expect(directes.error).toBeNull();
    expect(directes.data).toEqual([]);
    const parFonction = await c.client.rpc("mes_dettes");
    expect(parFonction.error).toBeNull();
    expect(parFonction.data).toEqual([]);
  });

  test("en détresse, aucune dépense ne se lit ni ne s'inscrit", async () => {
    const codes = await b.client.rpc("activer_code_detresse", {
      id_confirmation: await confirmerOperation(b, "code-detresse", {}),
      code_habituel: HABITUEL,
      code_detresse: DETRESSE,
    });
    expect(codes.error).toBeNull();
    const ouverture = await b.client.rpc("ouvrir_avec_code", {
      code: DETRESSE,
    });
    expect(ouverture.data).toBeNull();
    expect(ouverture.error).toBeNull();

    const lignes = await b.client.from("dettes").select("id");
    expect(lignes.error).toBeNull();
    expect(lignes.data).toEqual([]);
    const parFonction = await b.client.rpc("mes_dettes");
    expect(parFonction.error).toBeNull();
    expect(parFonction.data).toEqual([]);
    const { error } = await inscrire(b, a.id, 100, "Sous la menace");
    console.log(`Dépense en détresse ${error?.message}`);
    expect(error?.message).toBe(indisponible);

    // Avec le code habituel, B retrouve ses dépenses
    await b.client.rpc("ouvrir_avec_code", { code: HABITUEL });
    const retour = await b.client.from("dettes").select("id");
    expect(retour.data?.length).toBeGreaterThan(0);
  });
});

// L'authentificateur virtuel n'existe que dans Chromium.
// On ouvre donc les comptes dans Chromium, puis le test reprend les cookies de B.
test.describe("page Quittes sur téléphone", () => {
  let etatB: Awaited<ReturnType<BrowserContext["storageState"]>>;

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

    const { data: dette } = await inscrire(premier, second.id, 1250, "Pizza");
    const validation = await valider(second, dette, 1250);
    expect(validation.error).toBeNull();
    etatB = await second.contexte.storageState();
    await navigateur.close();
  });

  test("le solde avec un ami s'affiche sur iPhone @iphone", async ({
    context,
    page,
  }) => {
    await context.addCookies(etatB.cookies);
    await page.goto("/quittes");

    await expect(page.getByText(/^Vous devez 12,50\s\$ à/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Payer maintenant" }),
    ).toBeVisible();
    await verifierEtats(page, ["Pizza"], "Validée");

    const debordement = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(debordement, "défilement horizontal en pixels").toBeLessThanOrEqual(
      0,
    );
  });
});
