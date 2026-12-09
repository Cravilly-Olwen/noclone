"use client";

import Link from "next/link";
import { useEffect, useRef, type RefObject } from "react";
import { suivreDefilement } from "./animation";
import commun from "./commun.module.css";
import { Roulant } from "./Roulant";
import styles from "./Menu.module.css";

type Props = {
  racine: RefObject<HTMLDivElement | null>;
  hero: RefObject<HTMLElement | null>;
};

export function Menu({ racine, hero }: Props) {
  const menuRef = useRef<HTMLElement>(null);

  // On fait suivre la carte du héros à la barre, puis on la change en pilule flottante
  useEffect(
    () =>
      suivreDefilement(() => {
        const menu = menuRef.current;
        if (!menu || !racine.current || !hero.current) return;
        const haut = racine.current.getBoundingClientRect().top;
        const pilule = -haut > hero.current.offsetHeight * 0.72;
        menu.classList.toggle(styles.pilule, pilule);
        menu.style.marginTop = pilule ? "0px" : `${Math.min(0, haut)}px`;
      }),
    [racine, hero],
  );

  return (
    <div className={styles.ancrage}>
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
          <Link className={commun.bouton} href="/inscription">
            <Roulant>Ouvrir un compte</Roulant>
          </Link>
        </div>
      </nav>
    </div>
  );
}
