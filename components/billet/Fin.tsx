"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import button from "@/components/ui/Button.module.css";
import {
  borner,
  ecranTactile,
  ecrire,
  hauteurEcran,
  melanger,
  mouvementReduit,
  px,
  segment,
  sortieDouce,
  suivreDefilement,
} from "./animation";
import commun from "./commun.module.css";
import { Roulant } from "./Roulant";
import styles from "./Fin.module.css";

// On reprend la carte de fin du modèle, qui grandit et se précise en arrivant
export function Fin({ onRejouer }: { onRejouer: () => void }) {
  const carteRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  const texteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const carte = carteRef.current;
    const image = imageRef.current;
    const texte = texteRef.current;
    if (!carte || !image || !texte) return;
    const reduit = mouvementReduit();
    const tactile = ecranTactile();
    return suivreDefilement(() => {
      const hauteur = hauteurEcran();
      const r = carte.getBoundingClientRect();
      const p = reduit
        ? 1
        : sortieDouce(borner((hauteur - r.top) / (hauteur * 0.85)));
      ecrire(
        carte,
        "transform",
        `translate3d(0, 0, 0) scale(${melanger(0.9, 1, p).toFixed(4)})`,
      );
      ecrire(carte, "border-radius", px(melanger(40, 16, p)));
      ecrire(
        image,
        "transform",
        `translate3d(0, 0, 0) scale(${melanger(1.18, 1, p).toFixed(4)})`,
      );
      // Sur un écran tactile, on garde seulement le fondu, car un flou recalculé au défilement saccade
      if (!tactile) {
        ecrire(
          texte,
          "filter",
          `blur(${px(melanger(14, 0, segment(p, 0.35, 1)))})`,
        );
      }
      ecrire(texte, "opacity", melanger(0, 1, segment(p, 0.3, 0.9)).toFixed(3));
    });
  }, []);

  return (
    <div className={styles.cadre}>
      <div ref={carteRef} className={styles.carte}>
        <div ref={imageRef} className={styles.image}>
          <Image src="/billet/statue.webp" alt="" fill sizes="100vw" />
        </div>
        <span className={styles.teinte} />
        <section
          ref={texteRef}
          className={styles.texte}
          aria-labelledby="titre-fin"
        >
          <p>Une banque pensée contre la fraude</p>
          <h2 id="titre-fin">
            Ce qui est à vous <em>ne se copie pas.</em>
          </h2>
          <div className={styles.boutons}>
            {/* Le bouton plein reste celui des chiffres, le fond rouge le rendrait peu visible ici */}
            <Link
              className={`${button.button} ${button.secondary} ${styles.clair}`}
              href="/inscription"
            >
              <Roulant>Ouvrir un compte</Roulant>
            </Link>
            <a
              className={`${button.button} ${button.secondary} ${styles.clair}`}
              href="#demo"
              onClick={onRejouer}
            >
              <Roulant>Rejouer</Roulant>
            </a>
          </div>
        </section>
        <footer className={styles.pied}>
          <span>
            <strong>Noclone est une banque fictive.</strong> Aucune vraie donnée
            bancaire n’est demandée. Projet étudiant du cours 8WEB101, UQAC.
          </span>
          <nav className={styles.liens} aria-label="Pied de page">
            <Link href="/">Accueil</Link>
            <Link href="/connexion">Connexion</Link>
            <a href="https://github.com/Cravilly-Olwen/noclone">Code source</a>
          </nav>
        </footer>
      </div>
    </div>
  );
}
