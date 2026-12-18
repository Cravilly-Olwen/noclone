"use client";

import Link from "next/link";
import { useEffect, useRef, type RefObject } from "react";
import button from "@/components/ui/Button.module.css";
import { suivreDefilement } from "./animation";
import commun from "./commun.module.css";
import { Roulant } from "./Roulant";
import styles from "./Menu.module.css";

type Props = {
  racine: RefObject<HTMLDivElement | null>;
  hero: RefObject<HTMLElement | null>;
};

export function Menu({ racine, hero }: Props) {
  const ancrageRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLElement>(null);

  // On laisse la barre défiler avec la carte du héros, puis on la fixe en pilule flottante
  useEffect(() => {
    let pilule: boolean | null = null;
    return suivreDefilement(() => {
      const menu = menuRef.current;
      if (!menu || !racine.current || !hero.current) return;
      const haut = racine.current.getBoundingClientRect().top;
      const suivante = -haut > hero.current.offsetHeight * 0.72;
      if (suivante === pilule) return;
      pilule = suivante;
      menu.classList.toggle(styles.pilule, pilule);
      ancrageRef.current?.classList.toggle(styles.fixe, pilule);
    });
  }, [racine, hero]);

  return (
    <div ref={ancrageRef} className={styles.ancrage}>
      <nav ref={menuRef} className={styles.menu} aria-label="Menu principal">
        <Link className={styles.marque} href="/">
          Noclone
        </Link>
        <div className={styles.liens}>
          <a href="#billet">
            <Roulant>Le billet</Roulant>
          </a>
          <a href="#demo">
            <Roulant>La démo</Roulant>
          </a>
          <a href="#chiffres">
            <Roulant>Les chiffres</Roulant>
          </a>
        </div>
        <div className={styles.actions}>
          <Link className={styles.connexion} href="/connexion">
            <Roulant>Se connecter</Roulant>
          </Link>
          {/* On garde le contour ici, le bouton plein reste celui de chaque écran */}
          <Link
            className={`${button.button} ${button.secondary} ${styles.compact}`}
            href="/inscription"
          >
            <Roulant>Ouvrir un compte</Roulant>
          </Link>
        </div>
      </nav>
    </div>
  );
}
