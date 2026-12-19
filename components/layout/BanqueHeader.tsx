"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import button from "@/components/ui/Button.module.css";
import { creerClient } from "@/lib/supabase/client";
import styles from "./Header.module.css";

const liens = [
  // L'historique d'un compte fait partie de l'accueil
  { href: "/accueil", texte: "Accueil", actif: ["/accueil", "/comptes/"] },
  { href: "/virements", texte: "Virements" },
  { href: "/cartes", texte: "Cartes" },
  { href: "/amis", texte: "Amis" },
  { href: "/parametres/securite", texte: "Sécurité", actif: ["/parametres"] },
  { href: "/est-ce-vraiment-nous", texte: "Un appel ?" },
];

// En-tête de l'espace client, avec la marque et les pages de la banque.
// "use client", car il lit l'adresse pour marquer la page courante.
export function BanqueHeader() {
  const chemin = usePathname();
  const router = useRouter();

  async function deconnecter() {
    await creerClient().auth.signOut();
    router.replace("/connexion");
  }

  return (
    <header className={`${styles.header} ${styles.espaceClient}`}>
      <Link href="/accueil" className={styles.brand}>
        Noclone
      </Link>
      <nav aria-label="Espace client" className={styles.nav}>
        {liens.map((lien) => (
          <Link
            key={lien.href}
            href={lien.href}
            className={styles.link}
            // la page courante et ses sous-pages, par exemple /amis/check
            aria-current={
              (lien.actif ?? [lien.href]).some((debut) =>
                chemin.startsWith(debut),
              )
                ? "page"
                : undefined
            }
          >
            {lien.texte}
          </Link>
        ))}
      </nav>
      <button
        type="button"
        className={`${button.button} ${button.secondary} ${styles.compact}`}
        onClick={deconnecter}
      >
        Se déconnecter
      </button>
    </header>
  );
}
