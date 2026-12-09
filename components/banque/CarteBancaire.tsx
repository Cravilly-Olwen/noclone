// Carte bancaire Noclone.
//
// Paramètres
//   nom                surnom de la carte, ou nom du compte lié (« Compte chèques »)
//   numero             numéro complet de 16 chiffres
//   numeroVisible      affiche le numéro entier, sinon seulement les 4 derniers chiffres
//   couleur            cobalt, emerald, cherry ou lavender
//   dateExpiration     date au format AAAA-MM-JJ, affichée MM/AA
//   bloquee            une carte bloquée est grisée et porte un badge

import { Badge } from "@/components/ui/Badge";
import styles from "./CarteBancaire.module.css";

type Props = {
  nom: string;
  numero: string;
  numeroVisible?: boolean;
  couleur: "cobalt" | "emerald" | "cherry" | "lavender";
  dateExpiration: string;
  bloquee: boolean;
};

export function CarteBancaire({
  nom,
  numero,
  numeroVisible = false,
  couleur,
  dateExpiration,
  bloquee,
}: Props) {
  const [annee, mois] = dateExpiration.split("-");
  const derniersChiffres = numero.slice(-4);
  return (
    <article
      className={`${styles.carte} ${styles[couleur]} ${bloquee ? styles.bloquee : ""}`}
      aria-label={`Carte ${nom} se terminant par ${derniersChiffres}${bloquee ? ", bloquée" : ""}`}
    >
      <div className={styles.haut}>
        <span className={styles.marque}>Noclone</span>
        {bloquee && <Badge tone="danger">Bloquée</Badge>}
      </div>
      <p className={styles.numero}>
        {numeroVisible
          ? numero.match(/.{4}/g)?.join(" ")
          : `•••• ${derniersChiffres}`}
      </p>
      <div className={styles.bas}>
        <span>{nom}</span>
        <span className={styles.expiration}>
          {mois}/{annee.slice(2)}
        </span>
      </div>
    </article>
  );
}
