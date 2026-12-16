import Link from "next/link";
import type { Activite } from "@/lib/banque/comptes";
import { formaterMontant } from "@/lib/banque/comptes";
import styles from "@/app/(banque)/accueil/page.module.css";

type Props = {
  activites: Activite[];
  chargement: boolean;
  erreur: string;
};

export function ActiviteRecente({ activites, chargement, erreur }: Props) {
  return (
    <section className={styles.activitySection} aria-labelledby="activity-title">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="activity-title">Activité récente</h2>
          <p>Vos dernières opérations sur tous vos comptes</p>
        </div>
        <Link className={styles.textButton} href="/historique">
          Voir l’historique <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className={styles.activityList} id="activity-list">
        {chargement ? (
          <div className={styles.activityRow} role="status">Chargement de vos opérations…</div>
        ) : erreur ? (
          <div className={styles.activityRow} role="alert">Opérations indisponibles.</div>
        ) : activites.length === 0 ? (
          <div className={styles.activityRow}>Aucune opération récente.</div>
        ) : (
          activites.slice(0, 5).map((activite) => (
            <div className={styles.activityRow} key={activite.id}>
              <span className={styles.activityIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none">
                  <path d="M5 7h14M5 12h14M5 17h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                </svg>
              </span>
              <div className={styles.activityDetails}>
                <strong>{activite.libelle}</strong>
                <span>
                  {activite.compteNom} ·{" "}
                  {new Intl.DateTimeFormat("fr-FR", {
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                  }).format(new Date(activite.dateOperation))}
                </span>
              </div>
              <span
                className={`${styles.activityAmount} ${
                  activite.montantCents > 0 ? styles.activityAmountPositive : ""
                }`}
              >
                {activite.montantCents > 0 ? "+ " : ""}
                {formaterMontant(activite.montantCents)}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
