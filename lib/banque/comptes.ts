import { creerClient } from "@/lib/supabase/client";

export type TypeCompte = "cheque" | "epargne";

export type ProfilClient = {
  id: string;
  prenom: string;
  nom: string;
  courriel: string;
};

export type Compte = {
  id: string;
  nom: string;
  type: TypeCompte;
  soldeCents: number;
  dateCreation: string;
};

export type Activite = {
  id: number;
  libelle: string;
  categorie: string | null;
  montantCents: number;
  dateOperation: string;
  compteNom: string;
};

export type DonneesComptes = {
  comptes: Compte[];
  activites: Activite[];
};

type OperationBancaire = {
  id: number;
  compte_id: string;
  libelle: string;
  categorie: string | null;
  montant_cents: number;
  date_operation: string;
};

export async function lireProfilClient(): Promise<ProfilClient | null> {
  const supabase = creerClient();
  const {
    data: { session },
    error: erreurSession,
  } = await supabase.auth.getSession();
  if (erreurSession) throw new Error(erreurSession.message);
  if (!session) return null;

  const { data: client, error } = await supabase
    .from("clients")
    .select("prenom, nom")
    .eq("id", session.user.id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!client) throw new Error("Votre fiche client est introuvable.");

  return {
    id: session.user.id,
    prenom: client.prenom,
    nom: client.nom,
    courriel: session.user.email ?? "",
  };
}

export async function creerCompteClient(
  clientId: string,
  type: TypeCompte,
  nom: string,
): Promise<void> {
  const { error } = await creerClient()
    .from("comptes")
    .insert({ client_id: clientId, type, nom });
  if (error) throw new Error(error.message);
}

export async function lireDonneesComptes(
  clientId: string,
): Promise<DonneesComptes> {
  const supabase = creerClient();
  const { data: comptes, error } = await supabase
    .from("comptes")
    .select("id, nom, type, date_creation")
    .eq("client_id", clientId)
    .order("date_creation", { ascending: true });
  if (error) throw new Error(error.message);
  if (!comptes.length) return { comptes: [], activites: [] };

  const operations: OperationBancaire[] = [];
  const comptesIds = comptes.map((compte) => compte.id);
  const taillePage = 1000;
  for (let debut = 0; ; debut += taillePage) {
    const { data: page, error } = await supabase
      .from("operations")
      .select("id, compte_id, libelle, categorie, montant_cents, date_operation")
      .in("compte_id", comptesIds)
      .order("date_operation", { ascending: false })
      .order("id", { ascending: false })
      .range(debut, debut + taillePage - 1);
    if (error) throw new Error(error.message);
    operations.push(...page);
    if (page.length < taillePage) break;
  }

  const soldes = new Map<string, number>();
  for (const operation of operations) {
    const montant = Number(operation.montant_cents);
    if (!Number.isSafeInteger(montant)) {
      throw new Error("Le montant d’une opération est invalide.");
    }
    soldes.set(
      operation.compte_id,
      (soldes.get(operation.compte_id) ?? 0) + montant,
    );
  }

  const comptesFormates = comptes.map((compte) => {
    if (compte.type !== "cheque" && compte.type !== "epargne") {
      throw new Error(`Le type du compte « ${compte.nom} » est invalide.`);
    }
    return {
      id: compte.id,
      nom: compte.nom,
      type: compte.type,
      soldeCents: soldes.get(compte.id) ?? 0,
      dateCreation: compte.date_creation,
    };
  });

  const nomsComptes = new Map(comptes.map((compte) => [compte.id, compte.nom]));
  const activites = operations.map((operation) => ({
    id: operation.id,
    libelle: operation.libelle,
    categorie: operation.categorie,
    montantCents: Number(operation.montant_cents),
    dateOperation: operation.date_operation,
    compteNom: nomsComptes.get(operation.compte_id) ?? "",
  }));

  return { comptes: comptesFormates, activites };
}

export const formaterMontant = (montantCents: number) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
  }).format(montantCents / 100);
