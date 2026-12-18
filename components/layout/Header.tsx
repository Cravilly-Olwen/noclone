import Link from "next/link";
import button from "@/components/ui/Button.module.css";
import styles from "./Header.module.css";

// En-tête des pages publiques : la marque, la connexion et l'ouverture de compte.
export function Header() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        Noclone
      </Link>
      <nav aria-label="Navigation principale" className={styles.nav}>
        <Link href="/billet-quantique" className={styles.link}>
          Billet quantique
        </Link>
        <Link href="/connexion" className={styles.link}>
          Se connecter
        </Link>
        {/* un lien habillé en bouton : il change de page, il ne déclenche pas d'action */}
        {/* On garde le contour ici, le bouton rouge reste celui de la page */}
        <Link
          href="/inscription"
          className={`${button.button} ${button.secondary} ${styles.cta}`}
        >
          Ouvrir un compte
        </Link>
      </nav>
    </header>
  );
}
