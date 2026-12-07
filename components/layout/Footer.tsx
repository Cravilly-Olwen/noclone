import styles from "./Footer.module.css";

export function Footer() {
  return (
    <footer className={styles.footer}>
      <p>
        <strong>Noclone est une banque fictive.</strong> Projet étudiant du
        cours 8WEB101 à l&apos;UQAC : n&apos;y entrez jamais de vraies
        informations bancaires.
      </p>
      <p>
        <a href="https://github.com/Cravilly-Olwen/noclone">
          Code source sur GitHub
        </a>
      </p>
    </footer>
  );
}
