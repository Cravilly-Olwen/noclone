"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { creerClient } from "@/lib/supabase/client";
import { creerCompteClient, formaterMontant } from "@/lib/banque/comptes";
import { ActiviteRecente } from "@/components/banque/ActiviteRecente";
import { CompteCarte } from "@/components/banque/CompteCarte";
import { EspaceBanque } from "@/components/banque/EspaceBanque";
import { useEspaceBanque } from "@/hooks/useEspaceBanque";
import styles from "./page.module.css";

export default function PageAccueil() {
  const [dateTopbar, setDateTopbar] = useState("");
  const [dateAccueil, setDateAccueil] = useState("");
  const [erreurCompte, setErreurCompte] = useState("");
  const [messageCompte, setMessageCompte] = useState("");
  const [creationEnCours, setCreationEnCours] = useState(false);
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const [erreurDeconnexion, setErreurDeconnexion] = useState("");
  const [deconnecte, setDeconnecte] = useState(false);
  const {
    profil,
    comptes,
    activites,
    chargementComptes,
    erreurProfil,
    erreurChargementComptes,
    setComptes,
    setActivites,
    setErreurChargementComptes,
    actualiserComptes,
  } = useEspaceBanque();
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
    setErreurCompte("");
    setMessageCompte("");
    compteDialog.current?.showModal();
  }

  async function deconnecter() {
    setDeconnexionEnCours(true);
    setErreurDeconnexion("");
    try {
      const { error } = await creerClient().auth.signOut();
      if (error) throw new Error(error.message);
      setComptes([]);
      setActivites([]);
      setDeconnecte(true);
    } catch (erreur) {
      setErreurDeconnexion(
        erreur instanceof Error
          ? erreur.message
          : "Impossible de fermer votre session.",
      );
    } finally {
      setDeconnexionEnCours(false);
    }
  }

  async function creerCompte(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = event.currentTarget;
    const donnees = new FormData(formulaire);
    const nom = String(donnees.get("name") ?? "").trim();
    const type = donnees.get("type");
    if (!profil) {
      setErreurCompte("Connectez-vous pour ouvrir un compte.");
      return;
    }
    if (!nom || (type !== "cheque" && type !== "epargne")) {
      setErreurCompte("Vérifiez le nom et le type de compte.");
      return;
    }

    setCreationEnCours(true);
    setErreurCompte("");
    setMessageCompte("");
    try {
      await creerCompteClient(profil.id, type, nom);

      setMessageCompte(`Votre compte « ${nom} » a bien été créé.`);
      formulaire.reset();
      try {
        await actualiserComptes(profil.id);
      } catch (erreur) {
        setErreurChargementComptes(
          `Le compte a été créé, mais la liste n’a pas pu être actualisée : ${
            erreur instanceof Error
              ? erreur.message
              : "erreur inconnue"
          }`,
        );
      }
    } catch (erreur) {
      setErreurCompte(
        erreur instanceof Error
          ? erreur.message
          : "Impossible de créer le compte.",
      );
    } finally {
      setCreationEnCours(false);
    }
  }

  const soldeTotalCents = comptes.reduce(
    (total, compte) => total + compte.soldeCents,
    0,
  );

  if (deconnecte) {
    return (
      <main className={styles.logoutScreen}>
        <section className={styles.logoutCard}>
          <div className={styles.logoutCheck} aria-hidden="true">
            <svg viewBox="0 0 24 24" width="25" height="25" fill="none">
              <path d="m5 12 4.5 4.5L19 7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <h1>À bientôt{profil ? `, ${profil.prenom}` : ""}&nbsp;!</h1>
          <p>Votre session est fermée. Vos comptes restent en sécurité.</p>
          <Link className={styles.primaryButton} href="/connexion">
            Se reconnecter
          </Link>
        </section>
      </main>
    );
  }

  return (
    <>
      <EspaceBanque
        profil={profil}
        active="accueil"
        dateTopbar={dateTopbar}
        afficherNotifications
        onLogout={() => logoutDialog.current?.showModal()}
      >
          <section className={styles.welcomeRow} aria-labelledby="welcome-title">
            <div>
              <p className={styles.eyebrow}>{dateAccueil} · BANQUE EN LIGNE</p>
              <h1 id="welcome-title">
                Bonjour{profil ? ` ${profil.prenom}` : ""} <span aria-hidden="true">✳</span>
              </h1>
              <p className={styles.subtitle}>Voici un aperçu de vos finances.</p>
              {profil === null && (
                <p className={styles.subtitle}>
                  Connectez-vous pour accéder à vos comptes.{" "}
                  <Link href="/connexion">Se connecter</Link>
                </p>
              )}
              {erreurProfil && <p className={styles.subtitle} role="alert">{erreurProfil}</p>}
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
              <p className={styles.balanceAmount}>
                {chargementComptes
                  ? "Chargement…"
                  : erreurChargementComptes || !profil
                    ? "—"
                    : formaterMontant(soldeTotalCents)}
              </p>
              <div className={styles.balanceBottom}>
                <span className={styles.balanceNote}>Calculé à partir des opérations de vos comptes</span>
                <Link className={styles.balanceLink} href="/comptes">Voir les comptes <span aria-hidden="true">→</span></Link>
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
                <p>
                  {chargementComptes
                    ? "Chargement de vos comptes…"
                    : erreurChargementComptes
                      ? "Comptes indisponibles"
                      : `${comptes.length} compte${comptes.length > 1 ? "s" : ""} à votre nom`}
                </p>
              </div>
              <Link className={styles.textButton} href="/comptes">
                Tout afficher <span aria-hidden="true">→</span>
              </Link>
            </div>
            {erreurChargementComptes && <p className={styles.subtitle} role="alert">{erreurChargementComptes}</p>}
            <div className={styles.accountsGrid}>
              {comptes.map((compte) => <CompteCarte key={compte.id} compte={compte} />)}
            </div>
          </section>

          <ActiviteRecente
            activites={activites}
            chargement={chargementComptes}
            erreur={erreurChargementComptes}
          />
      </EspaceBanque>

      <dialog className={styles.dialog} ref={compteDialog} aria-labelledby="dialog-title">
        <form className={styles.dialogContent} onSubmit={creerCompte}>
          <div className={styles.dialogHeading}>
            <div><h2 id="dialog-title">Ouvrir un compte</h2><p>Choisissez le compte qui correspond à vos projets.</p></div>
            <button className={styles.closeButton} type="button" aria-label="Fermer" onClick={() => compteDialog.current?.close()}>×</button>
          </div>
          <label className={styles.formField}>
            <span>Type de compte</span>
            <select name="type" required>
              <option value="cheque">Compte chèques</option>
              <option value="epargne">Livret d’épargne</option>
            </select>
          </label>
          <label className={styles.formField}>
            <span>Nom du compte</span>
            <input name="name" type="text" maxLength={32} placeholder="Ex. Voyage, travaux…" required />
          </label>
          {messageCompte && <p className={styles.accountCreated} role="status">{messageCompte}</p>}
          {erreurCompte && <p className={styles.subtitle} role="alert">{erreurCompte}</p>}
          <div className={styles.dialogActions}>
            <button className={styles.cancelButton} type="button" onClick={() => compteDialog.current?.close()}>Annuler</button>
            <button className={styles.primaryButton} type="submit" disabled={creationEnCours}>
              {creationEnCours ? "Création…" : "Continuer"} <span aria-hidden="true">→</span>
            </button>
          </div>
        </form>
      </dialog>

      <dialog className={styles.dialog} ref={logoutDialog} aria-labelledby="logout-title">
        <div className={styles.dialogContent}>
          <div className={styles.dialogHeading}>
            <div><h2 id="logout-title">Quitter l’application&nbsp;?</h2><p>Votre session bancaire sur cet appareil sera fermée.</p></div>
            <button className={styles.closeButton} type="button" aria-label="Fermer" onClick={() => logoutDialog.current?.close()}>×</button>
          </div>
          <div className={styles.dialogActions}>
            <button className={styles.cancelButton} type="button" onClick={() => logoutDialog.current?.close()}>Annuler</button>
            <button className={styles.primaryButton} type="button" onClick={deconnecter} disabled={deconnexionEnCours}>
              {deconnexionEnCours ? "Déconnexion…" : "Me déconnecter"}
            </button>
          </div>
          {erreurDeconnexion && <p className={styles.subtitle} role="alert">{erreurDeconnexion}</p>}
        </div>
      </dialog>
    </>
  );
}