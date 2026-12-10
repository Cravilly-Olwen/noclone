import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientSupabase, courrielTest, ouvrirCompte } from "./outils";

// Les règles RLS doivent empêcher un client de voir les données d'un autre.
// On ouvre trois comptes A, B et C. Seuls B et C font le Check.
// A essaie ensuite de lire et de modifier les données de B.
// C peut lire la fiche de B, mais rien d'autre.

type Ligne = Record<string, unknown>;
type Session = {
  client: SupabaseClient;
  id: string;
  page: Page;
  contexte: BrowserContext;
};

let a: Session;
let b: Session;
let c: Session;
let comptesB: string[] = [];
let carteB = "";

async function ouvrirSession(browser: Browser): Promise<Session> {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  const courriel = courrielTest();
  await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  return { ...(await clientSupabase(contexte)), page, contexte };
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  a = await ouvrirSession(browser);
  b = await ouvrirSession(browser);
  c = await ouvrirSession(browser);

  // B affiche son code Check et on le lit dans la réponse de creer_code_check
  await b.page.goto("/amis/check");
  const reponseCode = b.page.waitForResponse("**/rpc/creer_code_check");
  await b.page.getByRole("button", { name: "Afficher mon code" }).click();
  const code = (await (await reponseCode).json()) as string;

  // C ouvre le lien du code et valide le Check avec sa passkey
  await c.page.goto(`/amis/check?code=${code}`);
  await c.page.getByRole("button", { name: "Valider le Check" }).click();
  await expect(c.page.getByText("Check réussi")).toBeVisible();

  // B signe une demande d'argent pour C
  await b.page.goto("/amis");
  await b.page.getByLabel("Ami", { exact: true }).selectOption(c.id);
  await b.page.getByLabel("Montant ($)").fill("12,34");
  await b.page.getByLabel("Motif").fill("Test T20");
  await b.page.getByRole("button", { name: "Signer la demande" }).click();
  await expect(b.page.getByText("Demande signée")).toBeVisible();

  // B envoie aussi un virement à C avec le plus long délai
  const comptes = await b.client.from("comptes").select("id, type");
  comptesB = (comptes.data ?? []).map((compte) => compte.id);
  const cheque = comptes.data?.find((compte) => compte.type === "cheque");
  const virement = await b.client.rpc("creer_virement", {
    compte: cheque?.id,
    beneficiaire_virement: c.id,
    montant: 100,
    motif_virement: "Test T20",
    delai_jours: 30,
  });
  expect(virement.error).toBeNull();

  const cartes = await b.client.from("cartes").select("id");
  carteB = cartes.data?.[0]?.id ?? "";

  // On donne à B un appel en cours pour que la table appels_banque ne soit pas vide
  await b.client.rpc("simuler_appel_banque");
});

test.afterAll(async () => {
  for (const session of [a, b, c]) await session?.contexte.close();
});

// La table comptes_demandes n'est lisible par personne, pas même par B
test("B voit bien ses nouvelles lignes", async () => {
  expect(comptesB.length).toBeGreaterThan(0);
  expect(carteB).not.toBe("");
  for (const table of [
    "amis",
    "demandes_argent",
    "virements",
    "appels_banque",
  ]) {
    const lignes = await b.client.from(table).select("*");
    console.log(`${table} ${lignes.data?.length} ligne(s) pour B`);
    expect(lignes.data?.length).toBeGreaterThan(0);
  }
});

// Pour chaque table on dit comment reconnaître et demander une ligne de B
const tables: {
  nom: string;
  deB: (ligne: Ligne) => boolean;
  filtreB: () => string | null;
}[] = [
  { nom: "clients", deB: (l) => l.id === b.id, filtreB: () => `id.eq.${b.id}` },
  ...[
    "passkeys",
    "confirmations",
    "codes_check",
    "codes_recuperation",
    "appels_banque",
    "comptes",
  ].map((nom) => ({
    nom,
    deB: (l: Ligne) => l.client_id === b.id,
    filtreB: () => `client_id.eq.${b.id}`,
  })),
  {
    nom: "amis",
    deB: (l) => l.client_id === b.id || l.ami_id === b.id,
    filtreB: () => `client_id.eq.${b.id},ami_id.eq.${b.id}`,
  },
  {
    nom: "demandes_argent",
    deB: (l) => l.auteur_id === b.id || l.destinataire_id === b.id,
    filtreB: () => `auteur_id.eq.${b.id},destinataire_id.eq.${b.id}`,
  },
  {
    nom: "virements",
    deB: (l) =>
      comptesB.includes(l.compte_id as string) || l.beneficiaire_id === b.id,
    filtreB: () =>
      `compte_id.in.(${comptesB.join(",")}),beneficiaire_id.eq.${b.id}`,
  },
  ...["operations", "comptes_demandes", "cartes"].map((nom) => ({
    nom,
    deB: (l: Ligne) => comptesB.includes(l.compte_id as string),
    filtreB: () => `compte_id.in.(${comptesB.join(",")})`,
  })),
  // Les défis n'ont pas de propriétaire et aucun client ne doit pouvoir les lire
  { nom: "defis", deB: () => true, filtreB: () => null },
];

for (const table of tables) {
  test(`A ne lit aucune ligne de B dans ${table.nom}`, async () => {
    const tout = await a.client.from(table.nom).select("*");
    // Un refus complet protège aussi les données de B
    if (tout.error) {
      console.log(`${table.nom} lecture refusée ${tout.error.message}`);
      return;
    }
    const lignesB = (tout.data as Ligne[]).filter(table.deB);
    console.log(
      `${table.nom} ${tout.data.length} ligne(s) visibles par A, ${lignesB.length} de B`,
    );
    expect(lignesB).toEqual([]);

    // On demande ensuite les lignes de B par son identifiant
    const filtre = table.filtreB();
    if (filtre) {
      const cible = await a.client.from(table.nom).select("*").or(filtre);
      expect(cible.error).toBeNull();
      expect(cible.data).toEqual([]);
    }
  });
}

test("C lit la fiche de B, son ami checké", async () => {
  const fiche = await c.client
    .from("clients")
    .select("id, prenom")
    .eq("id", b.id);
  expect(fiche.error).toBeNull();
  expect(fiche.data?.length).toBe(1);
});

test("C ne lit ni les comptes, ni les opérations, ni les cartes, ni les passkeys de B", async () => {
  const lectures = {
    comptes: await c.client.from("comptes").select("*").eq("client_id", b.id),
    operations: await c.client
      .from("operations")
      .select("*")
      .in("compte_id", comptesB),
    cartes: await c.client.from("cartes").select("*").in("compte_id", comptesB),
    passkeys: await c.client.from("passkeys").select("*").eq("client_id", b.id),
  };
  for (const [table, lecture] of Object.entries(lectures)) {
    console.log(`${table} ${lecture.data?.length ?? 0} ligne(s) de B pour C`);
    expect(lecture.error).toBeNull();
    expect(lecture.data).toEqual([]);
  }
});

test("A ne peut pas écrire directement dans une table", async () => {
  // On tente de se créditer de l'argent sans passer par une fonction du serveur
  const comptesA = await a.client.from("comptes").select("id");
  const ajout = await a.client.from("operations").insert({
    compte_id: comptesA.data?.[0]?.id,
    libelle: "Test T20",
    montant_cents: 100,
  });
  console.log(
    `Insertion dans operations ${ajout.error?.message ?? "acceptée"}`,
  );
  expect(ajout.error).not.toBeNull();

  // On tente de bloquer la carte de B par une mise à jour directe
  const maj = await a.client
    .from("cartes")
    .update({ bloquee: true })
    .eq("id", carteB)
    .select();
  console.log(
    `Mise à jour de cartes ${maj.error?.message ?? `${maj.data?.length} ligne(s) modifiée(s)`}`,
  );
  expect(maj.data ?? []).toEqual([]);
});

test("A ne peut pas bloquer la carte de B", async () => {
  const blocage = await a.client.rpc("bloquer_carte", { id_carte: carteB });
  console.log(`bloquer_carte ${blocage.error?.message ?? "acceptée"}`);
  expect(blocage.error).not.toBeNull();

  // On vérifie avec la session de B que sa carte est toujours active
  const carte = await b.client
    .from("cartes")
    .select("bloquee")
    .eq("id", carteB)
    .single();
  expect(carte.data?.bloquee).toBe(false);
});
