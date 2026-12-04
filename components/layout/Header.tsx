import Image from "next/image";
import Link from "next/link";
import button from "@/components/ui/Button.module.css";
import styles from "./Header.module.css";

export function Header() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        <Image src="/logo.svg" alt="" width={32} height={32} unoptimized />
        Noclone
      </Link>
      <nav aria-label="Navigation principale" className={styles.nav}>
        <Link href="/billet-quantique" className={styles.link}>
          Billet quantique
        </Link>
        <Link href="/connexion" className={styles.link}>
          Se connecter
        </Link>
        <Link
          href="/inscription"
          className={`${button.button} ${button.primary} ${styles.cta}`}
        >
          Ouvrir un compte
        </Link>
      </nav>
    </header>
  );
}
