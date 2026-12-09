"use client";

import { useEffect, useRef } from "react";
import { BILLET_DE_VITRINE } from "@/lib/billet";
import {
  cadreParcours,
  ecrire,
  hauteurEcran,
  mouvementReduit,
  px,
  suivreDefilement,
} from "./animation";
import { Billet } from "./Billet";
import commun from "./commun.module.css";
import styles from "./Parcours.module.css";

const ETAPES = [
  {
    ton: "argent",
    numero: "01",
    titre: "La banque émet",
    texte:
      "Elle tire seize photons au hasard et note leur secret dans son registre.",
  },
  {
    ton: "rouge",
    numero: "02",
    titre: "Le faussaire copie",
    texte: "Il doit deviner le filtre de chaque photon.",
  },
  {
    ton: "anthracite",
    numero: "03",
    titre: "La banque vérifie",
    texte: "Elle relit chaque photon avec le bon filtre et démasque la copie.",
  },
] as const;

function Icone({ ton }: { ton: (typeof ETAPES)[number]["ton"] }) {
  return (
    <svg
      className={styles.icone}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ton === "argent" && (
        <path d="M12 2c.6 5 4 9.4 9 10-5 .6-8.4 5-9 10-.6-5-4-9.4-9-10 5-.6 8.4-5 9-10z" />
      )}
      {ton === "rouge" && (
        <>
          <rect x="4" y="7" width="12" height="13" rx="2" />
          <path d="M8 7V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2" />
        </>
      )}
      {ton === "anthracite" && (
        <>
          <circle cx="11" cy="11" r="6.5" />
          <path d="M20.5 20.5l-4.9-4.9M8.4 11.2l1.9 1.9 3.4-3.8" />
        </>
      )}
    </svg>
  );
}

export function Parcours() {
  const sectionRef = useRef<HTMLElement>(null);
  const titreRef = useRef<HTMLHeadingElement>(null);
  const panneauxRef = useRef<(HTMLLIElement | null)[]>([]);
  const pivotsRef = useRef<(HTMLDivElement | null)[]>([]);
  const devantsRef = useRef<(HTMLDivElement | null)[]>([]);
  const morceauxRef = useRef<(HTMLDivElement | null)[]>([]);
  const dosRef = useRef<(HTMLDivElement | null)[]>([]);

  // On découpe le billet, on fait pivoter les panneaux puis on les écarte au fil du défilement
  useEffect(
    () =>
      suivreDefilement(() => {
        const section = sectionRef.current;
        if (!section) return;
        const reduit = mouvementReduit();
        const cadre = section.getBoundingClientRect();
        const vh = hauteurEcran();
        const p = reduit ? 1 : -cadre.top / (cadre.height - vh);
        const etat = cadreParcours(p, section.clientWidth, vh, reduit);
        ecrire(titreRef.current, "opacity", etat.opaciteTitre.toFixed(3));
        etat.panneaux.forEach((q, i) => {
          const panneau = panneauxRef.current[i];
          if (!panneau) return;
          // On fait chevaucher d'un pixel les panneaux encore entiers pour cacher la jointure
          ecrire(panneau, "width", px(q.largeur + (q.coupe < 0.02 ? 1 : 0)));
          ecrire(panneau, "height", px(q.hauteur));
          ecrire(
            panneau,
            "transform",
            `translate3d(${px(q.x - q.largeur / 2)}, ${px(q.y - q.hauteur / 2)}, 0) rotate(${q.rz.toFixed(2)}deg)`,
          );
          ecrire(
            pivotsRef.current[i],
            "transform",
            `rotateY(${q.ry.toFixed(2)}deg)`,
          );
          // On cache la face qui est de dos, car Safari ignore parfois backface-visibility
          const retourne = q.ry > 90;
          ecrire(
            devantsRef.current[i],
            "visibility",
            retourne ? "hidden" : "visible",
          );
          ecrire(
            dosRef.current[i],
            "visibility",
            retourne ? "visible" : "hidden",
          );
          const morceau = morceauxRef.current[i];
          ecrire(morceau, "width", px(etat.F));
          ecrire(morceau, "height", px(etat.H0));
          ecrire(
            morceau,
            "transform",
            `translate3d(${px(q.decalage)}, -50%, 0)`,
          );
          const r = px(10 * q.coupe);
          ecrire(
            devantsRef.current[i],
            "border-radius",
            i === 0
              ? `10px ${r} ${r} 10px`
              : i === 2
                ? `${r} 10px 10px ${r}`
                : r,
          );
        });
      }),
    [],
  );

  return (
    <section
      id="billet"
      ref={sectionRef}
      className={`${styles.parcours} ${commun.points}`}
    >
      <div className={styles.scene}>
        <h2 ref={titreRef} className={`${commun.titre} ${styles.titre}`}>
          <em>Comment</em> le billet se défend
        </h2>
        <ol className={styles.cartes}>
          {ETAPES.map((etape, i) => (
            <li
              key={etape.numero}
              ref={(element) => {
                panneauxRef.current[i] = element;
              }}
              className={styles.panneau}
            >
              <div
                ref={(element) => {
                  pivotsRef.current[i] = element;
                }}
                className={styles.pivot}
              >
                <div
                  ref={(element) => {
                    devantsRef.current[i] = element;
                  }}
                  className={`${styles.face} ${styles.devant}`}
                  aria-hidden="true"
                >
                  <div
                    ref={(element) => {
                      morceauxRef.current[i] = element;
                    }}
                    className={styles.morceau}
                  >
                    <Billet
                      photons={BILLET_DE_VITRINE}
                      etats={BILLET_DE_VITRINE.map(() => "visible")}
                      className={styles.billet}
                    />
                  </div>
                </div>
                <div
                  ref={(element) => {
                    dosRef.current[i] = element;
                  }}
                  className={`${styles.face} ${styles.dos} ${styles[etape.ton]}`}
                >
                  <div className={styles.contenu}>
                    <Icone ton={etape.ton} />
                    <h3>
                      <span className={styles.numero}>{etape.numero}</span>
                      {etape.titre}
                    </h3>
                    <p>{etape.texte}</p>
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
