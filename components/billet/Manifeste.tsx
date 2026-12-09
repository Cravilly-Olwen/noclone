"use client";

import { useEffect, useRef } from "react";
import {
  borner,
  ecrire,
  hauteurEcran,
  mouvementReduit,
  niveauMot,
  suivreDefilement,
} from "./animation";
import commun from "./commun.module.css";
import { Laurier } from "./Laurier";
import styles from "./Manifeste.module.css";

const MANIFESTE =
  "Un billet se photocopie, un mot de passe se vole, un code se dicte. Le nôtre est fait de lumière. Pour le copier, il faudrait le lire, et le lire suffit à l’abîmer. Vous gardez ce qui est à vous, le faussaire repart les mains vides.";

const MOTS = MANIFESTE.split(" ");

const BANDEAU = [
  "Seize photons",
  "Théorème de non-clonage",
  "Hasard quantique de l’ANU",
  "Stephen Wiesner, 1983",
  "99 % des faux démasqués",
];

const ALLURES = ["serif", "capitales", "mono", "gras", "large"] as const;

export function Manifeste() {
  const sectionRef = useRef<HTMLElement>(null);
  const motsRef = useRef<(HTMLSpanElement | null)[]>([]);

  // On éclaire les mots dans l'ordre de lecture pendant que la section reste figée
  useEffect(
    () =>
      suivreDefilement(() => {
        const section = sectionRef.current;
        if (!section) return;
        const cadre = section.getBoundingClientRect();
        const vh = hauteurEcran();
        const revele = mouvementReduit()
          ? 1
          : borner((vh * 0.25 - cadre.top) / (cadre.height - vh * 0.6));
        const mots = motsRef.current;
        mots.forEach((mot, i) => {
          ecrire(
            mot,
            "opacity",
            (0.26 + 0.74 * niveauMot(i, mots.length, revele)).toFixed(3),
          );
        });
      }),
    [],
  );

  return (
    <section
      ref={sectionRef}
      className={`${styles.manifeste} ${commun.points}`}
    >
      <div className={styles.scene}>
        <p className={styles.texte}>
          {MOTS.map((mot, i) => (
            <span
              key={i}
              ref={(element) => {
                motsRef.current[i] = element;
              }}
              className={styles.mot}
            >
              {mot}{" "}
            </span>
          ))}
        </p>
        <div className={styles.confiance}>
          <p className={styles.badge}>
            <Laurier />
            <span>
              Protégé par
              <br />
              la physique
            </span>
            <Laurier retourne />
          </p>
          <div className={styles.bandeau}>
            <div className={styles.piste}>
              {[0, 1].map((serie) => (
                <ul
                  key={serie}
                  className={styles.serie}
                  aria-hidden={serie === 1 ? true : undefined}
                >
                  {BANDEAU.map((element, i) => (
                    <li key={i} className={styles[ALLURES[i]]}>
                      {element}
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
