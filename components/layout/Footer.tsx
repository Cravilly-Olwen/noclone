import styles from "./Footer.module.css";

// Pied des pages publiques.
// La mention " banque fictive " est demandée sur chaque page par la proposition de projet.
export function Footer() {
  return (
    <footer className={styles.footer}>
      <p>
        <strong>Noclone est une banque fictive.</strong>
      </p>
      <p>
        <a href="https://github.com/Cravilly-Olwen/noclone">
          Code source sur GitHub
        </a>
      </p>
    </footer>
  );
}
