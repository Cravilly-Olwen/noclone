"use client";

// Historique d'un compte, avec son solde, les virements à venir et les opérations filtrables.
// "use client", car la page lit la session du navigateur et garde les filtres dans des états React.
//
// Sécurité
// Le RLS ne renvoie que les comptes du client connecté.
// Un identifiant qui n'est pas l'un de ses comptes affiche donc « Ce compte est introuvable ».

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import {
  formaterJour,
  formaterMontant,
  LigneOperation,
  ListeOperations,
} from "@/components/banque/Operations";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Timer } from "@/components/ui/Timer";
import champ from "@/components/ui/Field.module.css";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Operation = {
  id: number;
  libelle: string;
  categorie: string | null;
  montantCents: number;
  date: string;
  soldeApresCents: number;
};
type Virement = {
  id: string;
  beneficiaire: string;
  montantCents: number;
  motif: string;
  approbation: "en_attente" | "approuve" | "refuse" | null;
  dateExecution: string;
};
type Donnees = {
  nom: string;
  type: string;
  soldeCents: number;
  // Les opérations de la plus récente à la plus ancienne
  operations: Operation[];
  aVenir: Virement[];
  // Moment du chargement, qui sert de départ aux périodes
  chargeA: number;
};

type Periode = "30" | "90" | "tout";
type Sens = "tout" | "entrees" | "sorties";

const parPage = 50;
const formatUuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// On compare les textes sans majuscules ni accents
const normaliser = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

// Le compte et ses données, ou null s'il n'est pas l'un des comptes du client
async function lireDonnees(id: string): Promise<Donnees | null> {
  if (!formatUuid.test(id)) return null;
  const supabase = creerClient();

  // On exécute d'abord les virements échus, comme l'accueil, pour un solde à jour
  await supabase.rpc("executer_virements_echus").throwOnError();

  const [compte, operations, virements] = await Promise.all([
    supabase
      .from("comptes")
      .select("id, nom, type")
      .eq("id", id)
      .maybeSingle()
      .throwOnError(),
    supabase
      .from("operations")
      .select("id, libelle, categorie, montant_cents, date_operation")
      .eq("compte_id", id)
      .order("date_operation")
      .order("id")
      .throwOnError(),
    supabase
      .from("virements")
      .select(
        "id, beneficiaire_id, montant_cents, motif, approbation, date_execution",
      )
      .eq("compte_id", id)
      .eq("statut", "en_attente")
      .order("date_execution")
      .throwOnError(),
  ]);
  if (!compte.data) return null;

  // Le RLS laisse lire le nom des amis checkés
  const { data: fiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      virements.data.map((v) => v.beneficiaire_id),
    )
    .throwOnError();
  const nomAmi = (id: string) => {
    const fiche = fiches.find((f) => f.id === id);
    return fiche ? `${fiche.prenom} ${fiche.nom}` : "un ancien ami";
  };

  // On calcule le solde après chaque opération, de la plus ancienne à la plus récente
  let solde = 0;
  const lignes = operations.data.map((o) => {
    solde += o.montant_cents;
    return {
      id: o.id,
      libelle: o.libelle,
      categorie: o.categorie,
      montantCents: o.montant_cents,
      date: o.date_operation,
      soldeApresCents: solde,
    };
  });

  return {
    nom: compte.data.nom,
    type: compte.data.type,
    soldeCents: solde,
    operations: lignes.reverse(),
    aVenir: virements.data.map((v) => ({
      id: v.id,
      beneficiaire: nomAmi(v.beneficiaire_id),
      montantCents: v.montant_cents,
      motif: v.motif,
      approbation: v.approbation,
      dateExecution: v.date_execution,
    })),
    chargeA: Date.now(),
  };
}

export function Chargement() {
  return (
    <main aria-busy="true">
      <p role="status">Chargement de l&apos;historique…</p>
    </main>
  );
}

export function HistoriqueCompte({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  // undefined pendant le chargement, null pour un compte introuvable
  const [donnees, setDonnees] = useState<Donnees | null>();
  const [erreur, setErreur] = useState("");
  const [periode, setPeriode] = useState<Periode>("30");
  const [sens, setSens] = useState<Sens>("tout");
  const [recherche, setRecherche] = useState("");
  const [limite, setLimite] = useState(parPage);

  const recharger = useCallback(() => {
    lireDonnees(id)
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }, [id]);

  useEffect(recharger, [recharger]);

  // Si l'horloge de l'appareil avance, un virement échu peut ne pas être encore parti
  // On recharge alors toutes les cinq secondes jusqu'à son passage dans l'historique
  useEffect(() => {
    const enRetard = donnees?.aVenir.some(
      (v) => new Date(v.dateExecution).getTime() <= Date.now(),
    );
    if (!enRetard) return;
    const minuterie = setTimeout(recharger, 5000);
    return () => clearTimeout(minuterie);
  }, [donnees, recharger]);

  if (erreur) {
    return (
      <main>
        <h1>Historique du compte</h1>
        <p role="alert">{erreur}</p>
        <Link href="/accueil">Retour à l&apos;accueil</Link>
      </main>
    );
  }

  if (donnees === undefined) return <Chargement />;

  if (donnees === null) {
    return (
      <main>
        <h1>Ce compte est introuvable</h1>
        <p>
          Il n&apos;existe pas ou n&apos;appartient pas à votre espace client.
        </p>
        <Link href="/accueil">Retour à l&apos;accueil</Link>
      </main>
    );
  }

  // Une période commence à minuit, pour garder les journées entières
  const debut = new Date(donnees.chargeA);
  debut.setHours(0, 0, 0, 0);
  if (periode !== "tout") debut.setDate(debut.getDate() - Number(periode));
  const mot = normaliser(recherche.trim());

  const filtrees = donnees.operations.filter(
    (o) =>
      (periode === "tout" || new Date(o.date) >= debut) &&
      (sens === "tout" ||
        (sens === "entrees" ? o.montantCents > 0 : o.montantCents < 0)) &&
      normaliser(o.libelle).includes(mot),
  );
  const affichees = filtrees.slice(0, limite);

  // On regroupe les opérations affichées par jour, dans leur ordre
  const jours: { jour: string; operations: Operation[] }[] = [];
  for (const o of affichees) {
    const jour = formaterJour(o.date);
    if (jours.at(-1)?.jour !== jour) jours.push({ jour, operations: [] });
    jours.at(-1)?.operations.push(o);
  }

  const annonce =
    filtrees.length === 0
      ? "Aucune opération affichée."
      : affichees.length < filtrees.length
        ? `${affichees.length} opérations affichées sur ${filtrees.length}.`
        : `${filtrees.length} ${filtrees.length === 1 ? "opération affichée" : "opérations affichées"}.`;

  // Un filtre change la liste, on repart donc des 50 premières opérations
  function filtrer<T>(changer: (valeur: T) => void) {
    return (valeur: T) => {
      changer(valeur);
      setLimite(parPage);
    };
  }
  const changerPeriode = filtrer(setPeriode);
  const changerSens = filtrer(setSens);
  const changerRecherche = filtrer(setRecherche);

  return (
    <main>
      <div className={styles.tete}>
        <h1>{donnees.nom}</h1>
        <p className={styles.solde}>
          <span className={styles.etiquette}>Solde</span>
          <span className={styles.montant}>
            {formaterMontant(donnees.soldeCents)}
          </span>
        </p>
        <Link href="/accueil">Retour à l&apos;accueil</Link>
        {donnees.type === "coffre" && (
          <Link href="/coffres">Gérer ce coffre</Link>
        )}
      </div>

      {donnees.aVenir.length > 0 && (
        <section aria-labelledby="a-venir">
          <h2 id="a-venir">À venir</h2>
          <ul>
            {donnees.aVenir.map((v) => (
              <li key={v.id}>
                <strong>{v.beneficiaire}</strong>,{" "}
                {formaterMontant(v.montantCents)}
                {v.motif && ` pour "${v.motif}"`}
                {v.approbation === "en_attente" ? (
                  <Badge tone="warning">Attend votre ange gardien</Badge>
                ) : (
                  <Badge tone="warning">En attente</Badge>
                )}
                {v.approbation === "approuve" && (
                  <Badge tone="success">Approuvé par votre ange gardien</Badge>
                )}
                <p>
                  {v.approbation === "en_attente"
                    ? "Partira après l'accord de votre ange gardien, au plus tôt dans "
                    : "Part dans "}
                  {/* À la fin du délai on recharge, et le virement passe dans l'historique */}
                  <Timer
                    end={new Date(v.dateExecution).getTime()}
                    onEnd={recharger}
                  />
                </p>
              </li>
            ))}
          </ul>
          <Link href="/virements">
            Annuler un virement sur la page Virements
          </Link>
        </section>
      )}

      <section aria-labelledby="historique">
        <h2 id="historique">Historique</h2>
        <div className={styles.filtres}>
          <div className={champ.field}>
            <label htmlFor="periode">Période</label>
            <select
              id="periode"
              className={champ.input}
              value={periode}
              onChange={(e) => changerPeriode(e.target.value as Periode)}
            >
              <option value="30">30 derniers jours</option>
              <option value="90">90 derniers jours</option>
              <option value="tout">Tout</option>
            </select>
          </div>
          <div className={champ.field}>
            <label htmlFor="sens">Sens</label>
            <select
              id="sens"
              className={champ.input}
              value={sens}
              onChange={(e) => changerSens(e.target.value as Sens)}
            >
              <option value="tout">Tout</option>
              <option value="entrees">Entrées</option>
              <option value="sorties">Sorties</option>
            </select>
          </div>
          <Field
            label="Rechercher dans le libellé"
            type="search"
            value={recherche}
            onChange={(e) => changerRecherche(e.target.value)}
          />
        </div>

        <p role="status" aria-live="polite" className={styles.note}>
          {annonce}
        </p>

        {filtrees.length === 0 ? (
          <p>Aucune opération pour ces filtres.</p>
        ) : (
          jours.map(({ jour, operations }) => (
            <div key={jour} className={styles.jour}>
              <h3>{jour}</h3>
              <ListeOperations>
                {operations.map((o) => (
                  <LigneOperation
                    key={o.id}
                    libelle={o.libelle}
                    detail={o.categorie ?? "Sans catégorie"}
                    montantCents={o.montantCents}
                    soldeApresCents={o.soldeApresCents}
                  />
                ))}
              </ListeOperations>
            </div>
          ))
        )}

        {affichees.length < filtrees.length && (
          <Button
            variant="secondary"
            onClick={() => setLimite(limite + parPage)}
          >
            Afficher plus
          </Button>
        )}
      </section>
    </main>
  );
}
