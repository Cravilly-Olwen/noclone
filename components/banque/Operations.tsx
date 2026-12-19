// Lignes d'opération, partagées par l'historique d'un compte et l'accueil.
//
// Le sens d'une opération ne dépend jamais de la couleur seule.
// Le montant porte un signe plus ou moins, et un texte réservé aux lecteurs d'écran dit Entrée ou Sortie.

import type { ReactNode } from "react";
import styles from "./Operations.module.css";

// Montant en dollars canadiens, par exemple 25,00 $
export function formaterMontant(cents: number): string {
  return (cents / 100).toLocaleString("fr-CA", {
    style: "currency",
    currency: "CAD",
  });
}

// Montant signé avec un vrai signe moins, par exemple +30,00 $ ou −55,00 $
export function formaterMontantSigne(cents: number): string {
  return `${cents > 0 ? "+" : "−"}${formaterMontant(Math.abs(cents))}`;
}

// Jour complet, par exemple 18 décembre 2026
export function formaterJour(date: string): string {
  return new Date(date).toLocaleDateString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Jour et heure, par exemple 19 décembre 2026 à 15 h 12
export function formaterMoment(date: string): string {
  return new Date(date).toLocaleString("fr-CA", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Nom d'un compte dans une phrase, par exemple « du compte chèques » ou « du coffre Impôts »
export function nomDansPhrase(compte: { nom: string; type: string }): string {
  return compte.type === "coffre"
    ? `coffre ${compte.nom}`
    : compte.nom.toLowerCase();
}

export function ListeOperations({ children }: { children: ReactNode }) {
  return (
    <div className={styles.cadre}>
      <ul className={styles.liste}>{children}</ul>
    </div>
  );
}

type Props = {
  libelle: string;
  detail: string;
  montantCents: number;
  soldeApresCents?: number;
};

export function LigneOperation({
  libelle,
  detail,
  montantCents,
  soldeApresCents,
}: Props) {
  const entree = montantCents > 0;
  return (
    <li className={styles.ligne}>
      <div className={styles.texte}>
        <span className={styles.libelle}>{libelle}</span>
        <span className={styles.detail}>{detail}</span>
      </div>
      <div className={styles.chiffres}>
        <span className={`${styles.montant} ${entree ? styles.entree : ""}`}>
          <span className={styles.horsEcran}>
            {entree ? "Entrée " : "Sortie "}
          </span>
          {formaterMontantSigne(montantCents)}
        </span>
        {soldeApresCents !== undefined && (
          <span className={styles.solde}>
            Solde {formaterMontant(soldeApresCents)}
          </span>
        )}
      </div>
    </li>
  );
}
