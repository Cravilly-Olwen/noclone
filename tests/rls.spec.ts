import { expect, test, type Browser } from "@playwright/test";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clientSupabase, courrielTest, ouvrirCompte } from "./outils";

// Les règles RLS doivent empêcher un client de voir les données d'un autre.
// On ouvre deux comptes A et B sans les checker.
// A essaie ensuite de lire et de modifier les données de B.

type Ligne = Record<string, unknown>;

let a: { client: SupabaseClient; id: string };
let b: { client: SupabaseClient; id: string };
let comptesB: string[] = [];
let carteB = "";

async function ouvrirSession(browser: Browser) {
  const contexte = await browser.newContext();
  const page = await contexte.newPage();
  const courriel = courrielTest();
  await ouvrirCompte(page, courriel);
  console.log(`Compte de test ouvert ${courriel}`);
  const session = await clientSupabase(contexte);
  await contexte.close();
  return session;
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  a = await ouvrirSession(browser);
  b = await ouvrirSession(browser);

  // On relève les comptes et la carte de B avec sa propre session
  const comptes = await b.client.from("comptes").select("id");
  comptesB = (comptes.data ?? []).map((c) => c.id);
  const cartes = await b.client.from("cartes").select("id");
  carteB = cartes.data?.[0]?.id ?? "";

  // On donne à B un appel en cours pour que la table appels_banque ne soit pas vide
  await b.client.rpc("simuler_appel_banque");
});

test("B voit bien ses propres données", async () => {
  expect(comptesB.length).toBeGreaterThan(0);
  expect(carteB).not.toBe("");
  const appels = await b.client.from("appels_banque").select("id");
  expect(appels.data?.length).toBe(1);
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
  ...["operations", "virements", "comptes_demandes", "cartes"].map((nom) => ({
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
