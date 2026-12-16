import type { Compte } from "@/lib/banque/comptes";
import { formaterMontant } from "@/lib/banque/comptes";
import styles from "@/app/(banque)/accueil/page.module.css";

function IconeCompte({ epargne }: { epargne: boolean }) {
  return epargne ? (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 19V9l8-5 8 5v10M3 19h18M8 19v-6h8v6M7 9h.01M12 9h.01M17 9h.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
      <path d="M3 10h18M7 15h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function CompteCarte({ compte }: { compte: Compte }) {
  return (
    <article
      className={`${styles.accountCard} ${compte.type === "epargne" ? styles.savings : ""}`}
    >
      <div className={styles.accountTop}>
        <div className={styles.accountKind}>
          <span className={styles.accountIcon} aria-hidden="true">
            <IconeCompte epargne={compte.type === "epargne"} />
          </span>
          <div>
            <div className={styles.accountName}>{compte.nom}</div>
            <div className={styles.accountType}>
              {compte.type === "cheque" ? "Compte chèques" : "Compte épargne"}
            </div>
          </div>
        </div>
        <button className={styles.accountMenu} type="button" aria-label={`Options du compte ${compte.nom}`}>
          ···
        </button>
      </div>
      <p className={styles.accountBalance}>{formaterMontant(compte.soldeCents)}</p>
      <span className={styles.accountNumber}>
        Ouvert le {new Intl.DateTimeFormat("fr-FR").format(new Date(compte.dateCreation))}
      </span>
      <div className={styles.accountFooter}>
        <span>Compte Noclone</span>
        <strong>Actif</strong>
      </div>
    </article>
  );
}
