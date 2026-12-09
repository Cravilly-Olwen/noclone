"use client";

import Image from "next/image";
import { useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import { BILLET_DE_VITRINE } from "@/lib/billet";
import {
  borner,
  ecrire,
  mouvementReduit,
  px,
  suivreDefilement,
} from "./animation";
import { Billet } from "./Billet";
import styles from "./Hero.module.css";

const LIGNES = ["Copiez-nous.", "Vous n’y arriverez pas."].map((ligne) =>
  ligne.split(" "),
);

// On fait monter les mots l'un après l'autre, dans l'ordre de lecture
const delai = (ligne: number, mot: number) =>
  0.35 + (LIGNES.slice(0, ligne).flat().length + mot) * 0.07;

function abonnerHorloge(rappel: () => void) {
  const minuterie = window.setInterval(rappel, 15000);
  return () => window.clearInterval(minuterie);
}

// On affiche l'heure de Chicoutimi, qui suit le fuseau de Toronto
function lireHeure() {
  return new Date().toLocaleTimeString("fr-CA", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Toronto",
  });
}

export function Hero({ hero }: { hero: RefObject<HTMLElement | null> }) {
  const mainHaut = useRef<HTMLSpanElement>(null);
  const mainBas = useRef<HTMLSpanElement>(null);
  const heure = useSyncExternalStore(abonnerHorloge, lireHeure, () => "");

  // On écarte les deux mains à mesure que le héros quitte l'écran
  useEffect(
    () =>
      suivreDefilement(() => {
        const section = hero.current;
        if (!section || mouvementReduit()) return;
        const s = borner(
          -section.getBoundingClientRect().top / section.offsetHeight,
        );
        ecrire(
          mainHaut.current,
          "transform",
          `translate3d(${px(-40 * s)}, ${px(-60 * s)}, 0)`,
        );
        ecrire(
          mainBas.current,
          "transform",
          `translate3d(${px(40 * s)}, ${px(60 * s)}, 0)`,
        );
      }),
    [hero],
  );

  return (
    <section ref={hero} className={styles.hero}>
      <div className={styles.carte}>
        <div className={styles.art} aria-hidden="true">
          <Image
            className={styles.plaque}
            src="/billet/hero.webp"
            alt=""
            fill
            sizes="(max-width: 860px) 340vw, 115vw"
            loading="eager"
            fetchPriority="high"
          />
          <span className={styles.lueur} />
          {/* On fait glisser un parent, pour laisser la dérive CSS seule sur l'image */}
          <span ref={mainHaut} className={styles.glisse}>
            <Image
              className={`${styles.main} ${styles.mainHaut}`}
              src="/billet/hand-top.webp"
              alt=""
              width={500}
              height={400}
              sizes="(max-width: 860px) 110vw, 37vw"
              loading="eager"
            />
          </span>
          <span ref={mainBas} className={styles.glisse}>
            <Image
              className={`${styles.main} ${styles.mainBas}`}
              src="/billet/hand-bottom.webp"
              alt=""
              width={516}
              height={444}
              sizes="(max-width: 860px) 115vw, 38vw"
              loading="eager"
            />
          </span>
        </div>

        <div className={styles.texte}>
          <div className={styles.flottant}>
            <Billet
              photons={BILLET_DE_VITRINE}
              etats={BILLET_DE_VITRINE.map(() => "visible")}
            />
          </div>
          <h1>
            {LIGNES.map((mots, l) => (
              <span key={l} className={styles.ligne}>
                {mots.map((mot, i) => (
                  <span
                    key={i}
                    className={styles.mot}
                    style={{ animationDelay: `${delai(l, i)}s` }}
                  >
                    {mot}{" "}
                  </span>
                ))}
              </span>
            ))}
          </h1>
          <p
            className={`${styles.sousTitre} ${styles.mot}`}
            style={{ animationDelay: "0.85s" }}
          >
            Le billet impossible à contrefaire, l’idée qui a donné son nom à
            Noclone.
          </p>
        </div>

        <div className={styles.bas}>
          <span>{heure}</span>
          <span className={styles.defiler} aria-hidden="true">
            <span>Faites défiler</span>
            <span>Faites défiler</span>
          </span>
          <span>Chicoutimi, QC</span>
        </div>
      </div>
    </section>
  );
}
