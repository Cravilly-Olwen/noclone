"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EspaceBanque } from "@/components/banque/EspaceBanque";
import { useEspaceBanque } from "@/hooks/useEspaceBanque";
import { formaterMontant } from "@/lib/banque/comptes";
import { creerClient } from "@/lib/supabase/client";
import styles from "../accueil/page.module.css";

function formaterDate(date: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export default function PageHistorique() {
  const router = useRouter();
  const {
    profil,
    activites,
    chargementComptes,
    erreurProfil,
    erreurChargementComptes,
  } = useEspaceBanque();
  const [deconnexionEnCours, setDeconnexionEnCours] = useState(false);
  const [erreurDeconnexion, setErreurDeconnexion] = useState("");

  const revenus = activites
    .filter((activite) => activite.montantCents > 0)
    .reduce((total, activite) => total + activite.montantCents, 0);
  const depenses = -activites
    .filter((activite) => activite.montantCents < 0)
    .reduce((total, activite) => total + activite.montantCents, 0);
  const soldeNet = revenus - depenses;
  const erreur = erreurProfil || erreurChargementComptes;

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
    <EspaceBanque
      profil={profil}
      active="historique"
      onLogout={deconnecter}
      logoutDisabled={deconnexionEnCours}
      erreurDeconnexion={erreurDeconnexion}
    >
      <section className={styles.welcomeRow} aria-labelledby="history-title">
        <div>
          <p className={styles.eyebrow}>ESPACE PERSONNEL · ACTIVITÉ</p>
          <h1 id="history-title">Historique complet</h1>
          <p className={styles.subtitle}>
            {chargementComptes
              ? "Chargement de vos opérations…"
              : `${activites.length} opération${activites.length === 1 ? "" : "s"} sur tous vos comptes`}
          </p>
        </div>
      </section>

      {profil === null && !erreur && (
        <p className={styles.subtitle}>
          Connectez-vous pour consulter vos opérations.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      )}
      {erreur && <p className={styles.subtitle} role="alert">{erreur}</p>}

      <section className={styles.historySummary} aria-label="Résumé des opérations">
        <article className={styles.historyMetric}>
          <span>Total des entrées</span>
          <strong className={styles.historyIncome}>{formaterMontant(revenus)}</strong>
        </article>
        <article className={styles.historyMetric}>
          <span>Total des sorties</span>
          <strong className={styles.historyExpense}>{formaterMontant(-depenses)}</strong>
        </article>
        <article className={styles.historyMetric}>
          <span>Solde net des opérations</span>
          <strong>{formaterMontant(soldeNet)}</strong>
        </article>
      </section>

      <section aria-labelledby="operations-title">
        <div className={styles.sectionHeading}>
          <div>
            <h2 id="operations-title">Toutes les opérations</h2>
            <p>Classées de la plus récente à la plus ancienne</p>
          </div>
        </div>
        <div className={styles.activityList}>
          {chargementComptes ? (
            <div className={styles.activityRow} role="status">Chargement de vos opérations…</div>
          ) : erreur ? (
            <div className={styles.activityRow} role="alert">Impossible de charger l’historique.</div>
          ) : activites.length === 0 ? (
            <div className={styles.activityRow}>Aucune opération enregistrée.</div>
          ) : (
            activites.map((activite) => (
              <article className={styles.activityRow} key={activite.id}>
                <span className={styles.activityIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none">
                    <path d="M5 7h14M5 12h14M5 17h8" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
                  </svg>
                </span>
                <div className={styles.activityDetails}>
                  <strong>{activite.libelle}</strong>
                  <span>
                    {activite.compteNom} · {activite.categorie ?? "Autre"} ·{" "}
                    {formaterDate(activite.dateOperation)}
                  </span>
                </div>
                <span
                  className={`${styles.activityAmount} ${
                    activite.montantCents > 0 ? styles.activityAmountPositive : ""
                  }`}
                >
                  {activite.montantCents > 0 ? "+ " : ""}
                  {formaterMontant(activite.montantCents)}
                </span>
              </article>
            ))
          )}
        </div>
      </section>
    </EspaceBanque>
  );
}
