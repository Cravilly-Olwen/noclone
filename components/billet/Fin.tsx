"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import {
  borner,
  melanger,
  mouvementReduit,
  segment,
  sortieDouce,
  suivreDefilement,
} from "./animation";
import commun from "./commun.module.css";
import { Roulant } from "./Roulant";
import styles from "./Fin.module.css";

// On reprend la carte de fin du modèle, qui grandit et se précise en arrivant
export function Fin() {
  const carteRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLDivElement>(null);
  const texteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const carte = carteRef.current;
    const image = imageRef.current;
    const texte = texteRef.current;
    if (!carte || !image || !texte) return;
    const reduit = mouvementReduit();
    return suivreDefilement(() => {
      const hauteur = window.innerHeight;
      const r = carte.getBoundingClientRect();
      const p = reduit
        ? 1
        : sortieDouce(borner((hauteur - r.top) / (hauteur * 0.85)));
      carte.style.transform = `scale(${melanger(0.9, 1, p)})`;
      carte.style.borderRadius = `${melanger(40, 16, p)}px`;
      image.style.transform = `scale(${melanger(1.18, 1, p)})`;
      texte.style.filter = `blur(${melanger(14, 0, segment(p, 0.35, 1))}px)`;
      texte.style.opacity = String(melanger(0, 1, segment(p, 0.3, 0.9)));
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
            <Link className={commun.bouton} href="/inscription">
              <Roulant>Ouvrir un compte</Roulant>
            </Link>
            <a
              className={`${commun.boutonSecondaire} ${styles.clair}`}
              href="#demo"
            >
              <Roulant>Rejouer</Roulant>
            </a>
          </div>
        </section>
        <footer className={styles.pied}>
          <span>
            <strong>Noclone est une banque fictive.</strong> Projet étudiant du
            cours 8WEB101, UQAC.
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
