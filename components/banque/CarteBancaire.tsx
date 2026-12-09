// Carte bancaire Noclone, dans une des couleurs du PDF de présentation.
//
// Paramètres
//   nom                nom du compte lié, par exemple « Compte chèques »
//   derniersChiffres   les 4 derniers chiffres, seuls gardés par Noclone
//   couleur            cobalt, emerald, cherry ou lavender
//   dateExpiration     date au format AAAA-MM-JJ, affichée MM/AA
//   bloquee            une carte bloquée est grisée et porte un badge

import { Badge } from "@/components/ui/Badge";
import styles from "./CarteBancaire.module.css";

type Props = {
  nom: string;
  derniersChiffres: string;
  couleur: "cobalt" | "emerald" | "cherry" | "lavender";
  dateExpiration: string;
  bloquee: boolean;
};

export function CarteBancaire({
  nom,
  derniersChiffres,
  couleur,
  dateExpiration,
  bloquee,
}: Props) {
  const [annee, mois] = dateExpiration.split("-");
  return (
    <article
      className={`${styles.carte} ${styles[couleur]} ${bloquee ? styles.bloquee : ""}`}
      aria-label={`Carte ${nom} se terminant par ${derniersChiffres}${bloquee ? ", bloquée" : ""}`}
    >
      <div className={styles.haut}>
        <span className={styles.marque}>Noclone</span>
        {bloquee && <Badge tone="danger">Bloquée</Badge>}
      </div>
      <p className={styles.numero}>•••• {derniersChiffres}</p>
      <div className={styles.bas}>
        <span>{nom}</span>
        <span className={styles.expiration}>
          {mois}/{annee.slice(2)}
        </span>
      </div>
    </article>
  );
}
