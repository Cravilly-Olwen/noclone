"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { creerClient } from "@/lib/supabase/client";
import { creerCompteClient, formaterMontant } from "@/lib/banque/comptes";
import { CompteCarte } from "@/components/banque/CompteCarte";
import { EspaceBanque } from "@/components/banque/EspaceBanque";
import { useEspaceBanque } from "@/hooks/useEspaceBanque";
import styles from "../accueil/page.module.css";

export default function PageComptes() {
  const router = useRouter();
  const [erreurCreation, setErreurCreation] = useState("");
  const [messageCreation, setMessageCreation] = useState("");
  const [creationEnCours, setCreationEnCours] = useState(false);
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const [erreurDeconnexion, setErreurDeconnexion] = useState("");
  const {
    profil,
    comptes,
    chargementComptes: chargement,
    erreurProfil,
    erreurChargementComptes,
    setErreurChargementComptes,
    actualiserComptes,
  } = useEspaceBanque();
  const erreur = erreurProfil || erreurChargementComptes;
  const compteDialog = useRef<HTMLDialogElement>(null);

  const soldeTotalCents = comptes.reduce(
    (total, compte) => total + compte.soldeCents,
    0,
  );

  function ouvrirDialogCompte() {
    setErreurCreation("");
    setMessageCreation("");
    compteDialog.current?.showModal();
  }

  async function creerCompte(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formulaire = event.currentTarget;
    const donnees = new FormData(formulaire);
    const nom = String(donnees.get("name") ?? "").trim();
    const type = donnees.get("type");
    if (!profil) {
      setErreurCreation("Connectez-vous pour ouvrir un compte.");
      return;
    }
    if (!nom || (type !== "cheque" && type !== "epargne")) {
      setErreurCreation("Vérifiez le nom et le type de compte.");
      return;
    }

    setCreationEnCours(true);
    setErreurCreation("");
    setMessageCreation("");
    try {
      await creerCompteClient(profil.id, type, nom);

      setMessageCreation(`Votre compte « ${nom} » a bien été créé.`);
      formulaire.reset();
      try {
        await actualiserComptes(profil.id);
      } catch (cause) {
        setErreurChargementComptes(
          `Le compte a été créé, mais la liste n’a pas pu être actualisée : ${
            cause instanceof Error ? cause.message : "erreur inconnue"
          }`,
        );
      }
    } catch (cause) {
      setErreurCreation(
        cause instanceof Error
          ? cause.message
          : "Impossible de créer le compte.",
      );
    } finally {
      setCreationEnCours(false);
    }
  }

  async function deconnecter() {
    setDeconnexionEnCours(true);
    setErreurDeconnexion("");
    try {
      const { error } = await creerClient().auth.signOut();
      if (error) throw new Error(error.message);
      router.push("/connexion");
    } catch (cause) {
      setErreurDeconnexion(
        cause instanceof Error
          ? cause.message
          : "Impossible de fermer votre session.",
      );
    } finally {
      setDeconnexionEnCours(false);
    }
  }

  return (
    <>
      <EspaceBanque
        profil={profil}
        active="comptes"
        onLogout={deconnecter}
        logoutDisabled={deconnexionEnCours}
        erreurDeconnexion={erreurDeconnexion}
      >
          <section className={styles.welcomeRow} aria-labelledby="accounts-title">
            <div>
              <p className={styles.eyebrow}>ESPACE PERSONNEL · COMPTES</p>
              <h1 id="accounts-title">Tous mes comptes</h1>
              <p className={styles.subtitle}>
                {chargement
                  ? "Chargement de vos comptes…"
                  : `${comptes.length} compte${comptes.length > 1 ? "s" : ""} · Solde total ${formaterMontant(soldeTotalCents)}`}
              </p>
            </div>
            {profil ? (
              <button className={`${styles.primaryButton} ${styles.accountPageAction}`} type="button" onClick={ouvrirDialogCompte}>
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                Ouvrir un compte
              </button>
            ) : profil === null ? (
              <Link className={`${styles.primaryButton} ${styles.accountPageAction}`} href="/connexion">Se connecter</Link>
            ) : null}
          </section>

          {erreur && <p className={styles.subtitle} role="alert">{erreur}</p>}
          {profil === null && !erreur && (
            <p className={styles.subtitle}>Connectez-vous pour consulter vos comptes.</p>
          )}
          {chargement ? (
            <p className={styles.subtitle} role="status">Chargement de vos comptes…</p>
          ) : !erreur && profil && comptes.length === 0 ? (
            <p className={styles.subtitle}>Vous n’avez pas encore de compte. Vous pouvez en ouvrir un maintenant.</p>
          ) : null}

          <div className={styles.accountsGrid}>
            {comptes.map((compte) => <CompteCarte key={compte.id} compte={compte} />)}
          </div>
      </EspaceBanque>

      <dialog className={styles.dialog} ref={compteDialog} aria-labelledby="dialog-title">
        <form className={styles.dialogContent} onSubmit={creerCompte}>
          <div className={styles.dialogHeading}>
            <div>
              <h2 id="dialog-title">Ouvrir un compte</h2>
              <p>Choisissez le compte qui correspond à vos projets.</p>
            </div>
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
          {messageCreation && <p className={styles.accountCreated} role="status">{messageCreation}</p>}
          {erreurCreation && <p className={styles.subtitle} role="alert">{erreurCreation}</p>}
          <div className={styles.dialogActions}>
            <button className={styles.cancelButton} type="button" onClick={() => compteDialog.current?.close()}>Annuler</button>
            <button className={styles.primaryButton} type="submit" disabled={creationEnCours}>
              {creationEnCours ? "Création…" : "Créer le compte"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
