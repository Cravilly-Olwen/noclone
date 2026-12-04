import Image from "next/image";
import Link from "next/link";
import styles from "./Header.module.css";

export function Header() {
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        <Image src="/logo.svg" alt="" width={32} height={32} unoptimized />
        Noclone
      </Link>
      <nav aria-label="Navigation principale" className={styles.nav}>
        <Link href="/billet-quantique">Billet quantique</Link>
        <Link href="/connexion">Se connecter</Link>
        <Link href="/inscription" className={styles.cta}>
          Ouvrir un compte
        </Link>
      </nav>
    </header>
  );
}
