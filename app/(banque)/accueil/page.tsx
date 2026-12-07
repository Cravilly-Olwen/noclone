"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./page.module.css";

type Compte = {
  id: number;
  nom: string;
  type: string;
  solde: string;
  numero: string;
  tonalite: "courant" | "epargne" | "projet";
  pied: string;
  statut: string;
};

const comptesInitiaux: Compte[] = [
  {
    id: 1,
    nom: "Compte courant",
    type: "Compte individuel",
    solde: "849 561,62 €",
    numero: "4821",
    tonalite: "courant",
    pied: "IBAN FR76 •••• 4821",
    statut: "Compte principal",
  },
  {
    id: 2,
    nom: "Livret Noclone",
    type: "Épargne · 3 % annuel",
    solde: "521 000,00 €",
    numero: "9036",
    tonalite: "epargne",
    pied: "Intérêts ce mois",
    statut: "+ 130,02 €",
  },
];

function IconeCompte({ epargne = false }: { epargne?: boolean }) {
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

export default function PageAccueil() {
  const [dateTopbar, setDateTopbar] = useState("");
  const [dateAccueil, setDateAccueil] = useState("");
  const [onglet, setOnglet] = useState<"accueil" | "comptes">("accueil");
  const [comptes, setComptes] = useState(comptesInitiaux);
  const [messageCompte, setMessageCompte] = useState("");
  const [deconnecte, setDeconnecte] = useState(false);
  const compteDialog = useRef<HTMLDialogElement>(null);
  const logoutDialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    function mettreDate() {
      const maintenant = new Date();
      const texte = new Intl.DateTimeFormat("fr-FR", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(maintenant);
      setDateTopbar(texte.charAt(0).toUpperCase() + texte.slice(1));
      setDateAccueil(texte.toUpperCase());
    }
    mettreDate();
  }, []);

  function ouvrirDialogCompte() {
    setMessageCompte("");
    compteDialog.current?.showModal();
  }

  function montrerComptes() {
    setOnglet("comptes");
    document.querySelector("#comptes")?.scrollIntoView({ behavior: "smooth" });
  }

  function creerCompte(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = new FormData(event.currentTarget);
    const nom = String(formulaire.get("name") ?? "").trim();
    const tonalite = String(formulaire.get("type") ?? "courant") as Compte["tonalite"];
    if (!nom) return;

    const numero = String(Math.floor(1000 + Math.random() * 9000));
    const type = tonalite === "epargne"
      ? "Livret d’épargne"
      : tonalite === "projet"
        ? "Compte projet"
        : "Compte individuel";
    setComptes((courants) => [
      ...courants,
      {
        id: Date.now(),
        nom,
        type,
        solde: "0,00 €",
        numero,
        tonalite,
        pied: "Compte récemment ouvert",
        statut: "Actif",
      },
    ]);
    setMessageCompte(`Votre compte « ${nom} » a bien été créé.`);
    event.currentTarget.reset();
  }

  if (deconnecte) {
    return (
      <main className={styles.logoutScreen}>
        <section className={styles.logoutCard}>
          <div className={styles.logoutCheck} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="25" height="25" fill="none">
              <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1>À bientôt, Damien&nbsp;!</h1>
          <p>Vous êtes maintenant déconnectée de votre espace Noclone. Vos comptes restent en sécurité.</p>
          <button className={styles.primaryButton} type="button" onClick={() => setDeconnecte(false)}>
            Retour à l’accueil
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className={styles.appShell}>
      <aside className={styles.sidebar} aria-label="Navigation principale">
        <a className={styles.brand} href="#accueil" aria-label="Noclone, accueil">
          <span className={styles.brandMark} aria-hidden="true">
            <Image src="/icon.svg" width={36} height={36} alt="" priority />
          </span>
          <span className={styles.brandCopy}>
            <span className={styles.brandName}>noclone</span>
            <span className={styles.brandTagline}>Copiez-nous. Vous n’y arriverez pas.</span>
          </span>
        </a>
        <p className={styles.navLabel}>Espace personnel</p>
        <nav className={styles.navList} aria-label="Menu">
          <button
            className={`${styles.navLink} ${onglet === "accueil" ? styles.active : ""}`}
            type="button"
            aria-current={onglet === "accueil" ? "page" : undefined}
            onClick={() => {
              setOnglet("accueil");
              document.querySelector("#accueil")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m3.5 10 8.5-7 8.5 7v9a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3.5 19v-9Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
              <path d="M9 20.5v-7h6v7" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
            </svg>
            <span>Accueil</span>
          </button>
          <button
            className={`${styles.navLink} ${onglet === "comptes" ? styles.active : ""}`}
            type="button"
            aria-current={onglet === "comptes" ? "page" : undefined}
            onClick={montrerComptes}
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
              <path d="M3 10h18M7 15h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
            <span>Tous les comptes</span>
          </button>
        </nav>
        <div className={styles.sidebarBottom}>
          <div className={styles.helpCard}>
            <strong>Besoin d’un coup de main ?</strong>
            <p>Notre équipe est là pour vous, du lundi au vendredi.</p>
            <a href="mailto:bonjour@noclone.example">Contacter Noclone&nbsp; ↗</a>
          </div>
          <div className={styles.sidebarUser}>
            <div className={styles.avatar} aria-hidden="true">DB</div>
            <div className={styles.userInfo}>
              <strong>Damien Brun</strong>
              <span>Compte personnel</span>
            </div>
            <button className={styles.iconButton} type="button" aria-label="Quitter l’application" title="Quitter l’application" onClick={() => logoutDialog.current?.showModal()}>
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
                <path d="M10 17l5-5-5-5M15 12H3m9-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </aside>

      <main className={styles.main} id="accueil">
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
          <span className={styles.topbarDate}>{dateTopbar}</span>
          <button className={styles.iconButton} type="button" aria-label="Notifications">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" aria-hidden="true">
              <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <div className={styles.topbarProfile}>
            <div className={styles.avatar} aria-hidden="true">DB</div>
            <span>Damien</span>
          </div>
        </header>

        <div className={styles.content}>
          <section className={styles.welcomeRow} aria-labelledby="welcome-title">
            <div>
              <p className={styles.eyebrow}>{dateAccueil} · BANQUE EN LIGNE</p>
              <h1 id="welcome-title">Bonjour Damien <span aria-hidden="true">✳</span></h1>
              <p className={styles.subtitle}>Ravi de vous revoir. Voici un aperçu de vos finances.</p>
            </div>
            <button className={styles.primaryButton} type="button" onClick={ouvrirDialogCompte}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              Ouvrir un compte
            </button>
          </section>

          <section className={styles.overviewGrid} aria-label="Aperçu de vos finances">
            <article className={styles.balanceCard}>
              <div className={styles.balanceTop}>
                <span className={styles.balanceLabel}>Solde total de vos comptes</span>
                <span className={styles.balanceChip}>Mis à jour à l’instant</span>
              </div>
              <p className={styles.balanceAmount}>849 561,62&nbsp;€</p>
              <div className={styles.balanceBottom}>
                <span className={styles.balanceNote}>Ce mois-ci <strong>+ 4,8 %</strong> par rapport au mois dernier</span>
                <button className={styles.balanceLink} type="button" onClick={montrerComptes}>Voir les comptes <span aria-hidden="true">→</span></button>
              </div>
            </article>
            <article className={styles.actionCard}>
              <p>Un projet en tête&nbsp;?</p>
              <strong>Votre prochain compte en quelques clics.</strong>
              <button className={styles.secondaryButton} type="button" onClick={ouvrirDialogCompte}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                Découvrir nos comptes
              </button>
            </article>
          </section>

          <section id="comptes" aria-labelledby="accounts-title">
            <div className={styles.sectionHeading}>
              <div>
                <h2 id="accounts-title">Tous mes comptes</h2>
                <p>{comptes.length} compte{comptes.length > 1 ? "s" : ""} à votre nom</p>
              </div>
              <button className={styles.textButton} type="button" onClick={() => document.querySelector("#comptes")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                Tout afficher <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className={styles.accountsGrid}>
              {comptes.map((compte) => (
                <article className={`${styles.accountCard} ${compte.tonalite === "epargne" ? styles.savings : compte.tonalite === "projet" ? styles.projet : ""}`} key={compte.id}>
                  <div className={styles.accountTop}>
                    <div className={styles.accountKind}>
                      <span className={styles.accountIcon} aria-hidden="true"><IconeCompte epargne={compte.tonalite !== "courant"} /></span>
                      <div>
                        <div className={styles.accountName}>{compte.nom}</div>
                        <div className={styles.accountType}>{compte.type}</div>
                      </div>
                    </div>
                    <button className={styles.accountMenu} type="button" aria-label={`Options du compte ${compte.nom}`}>···</button>
                  </div>
                  <p className={styles.accountBalance}>{compte.solde}</p>
                  <span className={styles.accountNumber}>•••• •••• •••• {compte.numero}</span>
                  <div className={styles.accountFooter}>
                    <span>{compte.pied}</span>
                    <strong>{compte.statut}</strong>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <section className={styles.activitySection} aria-labelledby="activity-title">
            <div className={styles.sectionHeading}>
              <div><h2 id="activity-title">Activité récente</h2><p>Vos dernières opérations sur tous vos comptes</p></div>
              <button className={styles.textButton} type="button" onClick={() => document.querySelector("#activity-list")?.scrollIntoView({ behavior: "smooth", block: "center" })}>
                Voir l’historique <span aria-hidden="true">→</span>
              </button>
            </div>
            <div className={styles.activityList} id="activity-list">
              <div className={styles.activityRow}>
                <span className={styles.activityIcon} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M5 7h14M5 12h14M5 17h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /><path d="M18 16v4m-2-2h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg></span>
                <div className={styles.activityDetails}><strong>Virement reçu · Salaire</strong><span>Compte courant · Aujourd’hui, 09:14</span></div>
                <span className={`${styles.activityAmount} ${styles.activityAmountPositive}`}>+ 24 550,00&nbsp;€</span>
              </div>
              <div className={styles.activityRow}>
                <span className={styles.activityIcon} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M4 7h16l-1.5 12h-13L4 7ZM9 7a3 3 0 0 1 6 0M9 12v3m6-3v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
                <div className={styles.activityDetails}><strong>Louis Vuitton</strong><span>Compte courant · Hier, 16:42</span></div>
                <span className={styles.activityAmount}>− 16 500,00&nbsp;€</span>
              </div>
              <div className={styles.activityRow}>
                <span className={styles.activityIcon} aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /></svg></span>
                <div className={styles.activityDetails}><strong>Virement vers Livret Noclone</strong><span>Compte courant · 25 novembre 2026</span></div>
                <span className={styles.activityAmount}>− 20 000,00&nbsp;€</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <dialog className={styles.dialog} ref={compteDialog} aria-labelledby="dialog-title">
        <form className={styles.dialogContent} onSubmit={creerCompte}>
          <div className={styles.dialogHeading}>
            <div><h2 id="dialog-title">Ouvrir un compte</h2><p>Choisissez le compte qui correspond à vos projets.</p></div>
            <button className={styles.closeButton} type="button" aria-label="Fermer" onClick={() => compteDialog.current?.close()}>×</button>
          </div>
          <label className={styles.formField}>
            <span>Type de compte</span>
            <select name="type" required>
              <option value="courant">Compte courant</option>
              <option value="epargne">Livret d’épargne</option>
              <option value="projet">Compte projet</option>
            </select>
          </label>
          <label className={styles.formField}>
            <span>Nom du compte</span>
            <input name="name" type="text" maxLength={32} placeholder="Ex. Voyage, travaux…" required />
          </label>
          {messageCompte && <p className={styles.accountCreated} role="status">{messageCompte}</p>}
          <div className={styles.dialogActions}>
            <button className={styles.cancelButton} type="button" onClick={() => compteDialog.current?.close()}>Annuler</button>
            <button className={styles.primaryButton} type="submit">Continuer <span aria-hidden="true">→</span></button>
          </div>
        </form>
      </dialog>

      <dialog className={styles.dialog} ref={logoutDialog} aria-labelledby="logout-title">
        <div className={styles.dialogContent}>
          <div className={styles.dialogHeading}>
            <div><h2 id="logout-title">Quitter l’application&nbsp;?</h2><p>Vous serez déconnectée de votre espace bancaire sur cet appareil.</p></div>
            <button className={styles.closeButton} type="button" aria-label="Fermer" onClick={() => logoutDialog.current?.close()}>×</button>
          </div>
          <div className={styles.dialogActions}>
            <button className={styles.cancelButton} type="button" onClick={() => logoutDialog.current?.close()}>Annuler</button>
            <button className={styles.primaryButton} type="button" onClick={() => { logoutDialog.current?.close(); setDeconnecte(true); }}>Me déconnecter</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}