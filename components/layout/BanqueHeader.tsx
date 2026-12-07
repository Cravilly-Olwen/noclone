"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Header.module.css";

const liens = [
  { href: "/virements", texte: "Virements" },
  { href: "/amis", texte: "Amis" },
  { href: "/parametres/securite", texte: "Sécurité" },
];

// En-tête de l'espace client : la marque et les pages de la banque.
// « use client », car il lit l'adresse pour marquer la page courante.
export function BanqueHeader() {
  const chemin = usePathname();
  return (
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>
        Noclone
      </Link>
      <nav aria-label="Espace client" className={styles.nav}>
        {liens.map((lien) => (
          <Link
            key={lien.href}
            href={lien.href}
            className={styles.link}
            // la page courante et ses sous-pages, par exemple /amis/check
            aria-current={chemin.startsWith(lien.href) ? "page" : undefined}
          >
            {lien.texte}
          </Link>
        ))}
      </nav>
    </header>
  );
}
