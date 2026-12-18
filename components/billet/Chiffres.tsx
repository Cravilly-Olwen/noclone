"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CHANCE_QU_UN_FAUX_PASSE, NOMBRE_PHOTONS } from "@/lib/billet";
import button from "@/components/ui/Button.module.css";
import {
  borner,
  hauteurEcran,
  mouvementReduit,
  sortieDouce,
  suivreDefilement,
} from "./animation";
import commun from "./commun.module.css";
import { Compteur } from "./Compteur";
import { Roulant } from "./Roulant";
import styles from "./Chiffres.module.css";

// On affiche une proportion en pourcentage français avec une décimale
function pourcentage(valeur: number) {
  return valeur.toLocaleString("fr-CA", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
}

// On fait monter un compteur vers sa cible à mesure que la section entre
function valeurA(cible: number, p: number) {
  return cible * sortieDouce(borner(p));
}

export function Chiffres({ onRejouer }: { onRejouer: () => void }) {
  const sectionRef = useRef<HTMLElement>(null);
  const [avancee, setAvancee] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const reduit = mouvementReduit();
    return suivreDefilement(() => {
      const hauteur = hauteurEcran();
      const r = section.getBoundingClientRect();
      const p = reduit ? 1 : borner((hauteur - r.top) / (hauteur * 0.9));
      // On arrondit pour ne redessiner que lorsque l'affichage change
      setAvancee(Math.round(p * 100) / 100);
    });
  }, []);

  const photons = Math.round(valeurA(NOMBRE_PHOTONS, avancee));
  const dixiemes = Math.round(valeurA(CHANCE_QU_UN_FAUX_PASSE * 1000, avancee));
  const entree = avancee > 0.35;

  return (
    <section
      ref={sectionRef}
      id="chiffres"
      className={`${styles.chiffres} ${entree ? styles.entree : ""}`}
      aria-labelledby="titre-chiffres"
    >
      <header className={commun.tete}>
        <h2
          id="titre-chiffres"
          className={`${commun.titre} ${commun.titreGrand}`}
        >
          <em>Les</em> chiffres
        </h2>
        <p>Ce que garantit la physique, en deux nombres</p>
      </header>
      <div className={styles.cartes}>
        <div className={styles.carte}>
          <span className={styles.pastille} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle cx="12" cy="12" r="3.2" />
              <path d="M4 20L20 4" />
            </svg>
          </span>
          <p className={styles.nombre}>
            <Compteur valeur={String(photons).padStart(2, "0")} />
          </p>
          <p className={styles.libelle}>photons par billet</p>
        </div>
        <div className={styles.carte}>
          <span className={styles.pastille} aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M20.5 20.5l-4.9-4.9" />
            </svg>
          </span>
          <p className={styles.nombre}>
            <Compteur valeur={pourcentage(dixiemes / 1000)} />
          </p>
          <p className={styles.libelle}>de chances qu’un faux passe</p>
        </div>
      </div>
      <div className={styles.liens}>
        <Link
          className={`${button.button} ${button.primary}`}
          href="/inscription"
        >
          <Roulant>Ouvrir un compte</Roulant>
        </Link>
        <a
          className={`${button.button} ${button.secondary}`}
          href="#demo"
          onClick={onRejouer}
        >
          <Roulant>Rejouer la démo</Roulant>
        </a>
      </div>
    </section>
  );
}
