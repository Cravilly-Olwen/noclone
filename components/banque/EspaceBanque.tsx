import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ProfilClient } from "@/lib/banque/comptes";
import styles from "@/app/(banque)/accueil/page.module.css";

type Props = {
  profil: ProfilClient | null | undefined;
  active: "accueil" | "comptes" | "historique";
  children: ReactNode;
  onLogout: () => void;
  dateTopbar?: string;
  afficherNotifications?: boolean;
  logoutDisabled?: boolean;
  erreurDeconnexion?: string;
};

export function EspaceBanque({
  profil,
  active,
  children,
  onLogout,
  dateTopbar,
  afficherNotifications = false,
  logoutDisabled = false,
  erreurDeconnexion,
}: Props) {
  const initiales = profil
    ? `${profil.prenom.charAt(0)}${profil.nom.charAt(0)}`.toLocaleUpperCase("fr")
    : "?";

  return (
    <div className={styles.appShell}>
      <aside className={styles.sidebar} aria-label="Navigation principale">
        <Link className={styles.brand} href="/accueil" aria-label="Noclone, accueil">
          <span className={styles.brandMark} aria-hidden="true">
            <Image src="/icon.svg" width={36} height={36} alt="" priority />
          </span>
          <span className={styles.brandCopy}>
            <span className={styles.brandName}>noclone</span>
            <span className={styles.brandTagline}>Copiez-nous. Vous n’y arriverez pas.</span>
          </span>
        </Link>
        <p className={styles.navLabel}>Espace personnel</p>
        <nav className={styles.navList} aria-label="Menu">
          <Link
            className={`${styles.navLink} ${active === "accueil" ? styles.active : ""}`}
            href="/accueil"
            aria-current={active === "accueil" ? "page" : undefined}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m3.5 10 8.5-7 8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19v-9Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M9 20.5v-7h6v7" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
            <span>Accueil</span>
          </Link>
          <Link
            className={`${styles.navLink} ${active === "comptes" ? styles.active : ""}`}
            href="/comptes"
            aria-current={active === "comptes" ? "page" : undefined}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
              <path d="M3 10h18M7 15h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            <span>Tous les comptes</span>
          </Link>
          <Link
            className={`${styles.navLink} ${active === "historique" ? styles.active : ""}`}
            href="/historique"
            aria-current={active === "historique" ? "page" : undefined}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
              <path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Historique</span>
          </Link>
        </nav>
        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}>
            <strong>Besoin d’un coup de main ?</strong>
            <p>Notre équipe est là pour vous, du lundi au vendredi.</p>
            <a href="mailto:bonjour@noclone.example">Contacter Noclone&nbsp; ↗</a>
          </div>
          <div className={styles.sidebarUser}>
            <div className={styles.avatar} aria-hidden="true">{initiales}</div>
            <div className={styles.userInfo}>
              <strong>
                {profil === undefined
                  ? "Chargement…"
                  : profil
                    ? `${profil.prenom} ${profil.nom}`
                    : "Aucun client connecté"}
              </strong>
              <span>{profil?.courriel ?? ""}</span>
            </div>
            {(active === "accueil" || profil) && (
              <button
                className={styles.iconButton}
                type="button"
                aria-label="Quitter l’application"
                title="Quitter l’application"
                onClick={onLogout}
                disabled={logoutDisabled}
              >
                <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
                  <path d="M10 17l5-5-5-5M15 12H3m9-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </div>
          {erreurDeconnexion && <p className={styles.subtitle} role="alert">{erreurDeconnexion}</p>}
        </div>
      </aside>

      <main className={styles.main} id={active === "accueil" ? "accueil" : undefined}>
        <header className={styles.topbar}>
          <div className={styles.mobileBrand} aria-label="Noclone">
            <span className={styles.brandMark} aria-hidden="true">
              <Image src="/icon.svg" width={30} height={30} alt="" />
            </span>
            <span className={styles.brandName}>noclone</span>
          </div>
          <div className={styles.secureStatus}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
              <path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="m9 12 2 2 4-4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Espace sécurisé
          </div>
          {dateTopbar && <span className={styles.topbarDate}>{dateTopbar}</span>}
          {afficherNotifications && (
            <button className={styles.iconButton} type="button" aria-label="Notifications">
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
                <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}
          {(active === "accueil" || profil) && (
            <div className={styles.topbarProfile}>
              <div className={styles.avatar} aria-hidden="true">{initiales}</div>
              <span>{profil?.prenom ?? ""}</span>
            </div>
          )}
        </header>
        <div className={styles.content}>{children}</div>
      </main>
    </div>
  );
}
