"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { BILLET_DE_VITRINE, type Filtre } from "@/lib/billet";
import button from "@/components/ui/Button.module.css";
import {
  cadreDemo,
  ecrire,
  hauteurEcran,
  mouvementReduit,
  px,
  suivreDefilement,
} from "./animation";
import { Billet, type EtatPhoton } from "./Billet";
import commun from "./commun.module.css";
import { Compteur } from "./Compteur";
import {
  nombreDeFaux,
  type ActionsDemonstration,
  type Demonstration,
} from "./demonstration";
import styles from "./Demo.module.css";

const HEXADECIMAL = "0123456789ABCDEF";
const NUMERO_VIDE = "NC 0000 0000 0000";

const ETAPES = [
  {
    titre: "La banque émet",
    consigne: "Elle tire seize photons au hasard et garde leur secret.",
  },
  {
    titre: "Le faussaire copie",
    consigne:
      "Choisissez un filtre pour chaque photon, puis copiez le billet avec ce que vous avez lu.",
  },
  {
    titre: "La banque vérifie",
    consigne: "Elle relit chaque photon de la copie avec le bon filtre.",
  },
] as const;

function Glyphe({ filtre }: { filtre: Filtre }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={styles.glyphe}>
      {filtre === "droit" ? (
        <path d="M10 3v14M3 10h14" />
      ) : (
        <path d="M5 5l10 10M15 5L5 15" />
      )}
    </svg>
  );
}

type Props = { demo: Demonstration; actions: ActionsDemonstration };

export function Demo({ demo, actions }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const titreRef = useRef<HTMLHeadingElement>(null);
  const sousTitreRef = useRef<HTMLParagraphElement>(null);
  const carrouselRef = useRef<HTMLDivElement>(null);
  const titresEtapesRef = useRef<(HTMLHeadingElement | null)[]>([]);
  const etapePrecedente = useRef(demo.etape);

  // On fait rétrécir le grand titre et monter le carrousel au fil du défilement
  useEffect(() => {
    const section = sectionRef.current;
    const titre = titreRef.current;
    const carrousel = carrouselRef.current;
    if (!section || !titre || !carrousel) return;
    const reduit = mouvementReduit();
    return suivreDefilement(() => {
      const hauteur = hauteurEcran();
      const r = section.getBoundingClientRect();
      const p = reduit ? 1 : -r.top / (r.height - hauteur);
      const telephone = section.clientWidth < 760;
      const c = cadreDemo(p, telephone ? 1.7 : 3.3, reduit);
      ecrire(
        titre,
        "transform",
        `translate3d(0, ${px(c.montee * (hauteur * 0.5 - 130))}, 0) scale(${c.echelle.toFixed(4)})`,
      );
      ecrire(
        carrousel,
        "transform",
        `translate3d(0, ${px(c.carrouselY * hauteur * 0.6)}, 0)`,
      );
      ecrire(carrousel, "opacity", c.carrouselOpacite.toFixed(3));
      ecrire(sousTitreRef.current, "opacity", c.sousTitreOpacite.toFixed(3));
    });
  }, []);

  // Quand une étape glisse au centre, on y place le focus si on l'avait perdu
  useEffect(() => {
    if (etapePrecedente.current === demo.etape) return;
    etapePrecedente.current = demo.etape;
    const actif = document.activeElement;
    const perdu =
      !actif ||
      actif === document.body ||
      carrouselRef.current?.contains(actif);
    if (perdu) {
      titresEtapesRef.current[demo.etape]?.focus({ preventScroll: true });
    }
  }, [demo.etape]);

  const { billet, copie, resultats } = demo;
  const photons = billet?.photons ?? BILLET_DE_VITRINE;
  const numero = billet?.numero ?? NUMERO_VIDE;
  const faux = resultats ? nombreDeFaux(resultats) : 0;
  const etatsCopie: EtatPhoton[] | undefined = resultats
    ? resultats.map((juste) => (juste ? "juste" : "faux"))
    : copie?.map(() => "visible");
  const etatsOriginal: EtatPhoton[] | undefined = resultats
    ? photons.map(() => "visible")
    : undefined;

  function contenu(i: number) {
    if (i === 0) {
      return (
        <>
          <div className={styles.visuel}>
            <Billet
              photons={photons}
              numero={numero}
              className={styles.billetSeul}
            />
          </div>
          <p className={styles.numero}>
            <span>Numéro</span>
            <Compteur valeur={numero} alphabet={HEXADECIMAL} />
          </p>
          <div className={styles.commandes}>
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={actions.emettre}
              disabled={demo.enCours || billet !== null}
            >
              {demo.enCours
                ? "Émission…"
                : billet
                  ? "Billet émis"
                  : "Émettre un billet"}
            </button>
            {billet && (
              <span
                className={`${styles.badge} ${billet.source === "anu" ? styles.anu : styles.secours}`}
              >
                {billet.source === "anu"
                  ? "Hasard quantique de l’ANU"
                  : "Générateur de secours"}
              </span>
            )}
          </div>
        </>
      );
    }
    if (i === 1) {
      return (
        <>
          <div className={styles.visuel}>
            {copie ? (
              <div
                key="copie"
                className={`${styles.billetSeul} ${styles.apparait}`}
              >
                <Billet
                  photons={copie}
                  etats={etatsCopie}
                  variante="copie"
                  numero={numero}
                />
              </div>
            ) : (
              <Billet
                photons={photons}
                numero={numero}
                className={styles.billetSeul}
              />
            )}
          </div>
          <ol className={styles.filtres} aria-label="Filtre choisi par photon">
            {demo.filtres.map((filtre, rang) => (
              <li key={rang}>
                <button
                  type="button"
                  aria-pressed={filtre === "penche"}
                  aria-label={`Filtre penché pour le photon ${rang + 1}`}
                  title={`Photon ${rang + 1}, filtre ${filtre === "droit" ? "droit" : "penché"}`}
                  disabled={copie !== null}
                  onClick={() =>
                    actions.choisir(
                      rang,
                      filtre === "droit" ? "penche" : "droit",
                    )
                  }
                >
                  <Glyphe filtre={filtre} />
                </button>
              </li>
            ))}
          </ol>
          <p className={styles.legende} aria-hidden="true">
            <Glyphe filtre="droit" /> droit
            <Glyphe filtre="penche" /> penché
          </p>
          <div className={styles.commandes}>
            <button
              type="button"
              className={`${button.button} ${button.secondary}`}
              onClick={actions.deviner}
              disabled={copie !== null}
            >
              Deviner au hasard
            </button>
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={actions.copier}
              disabled={copie !== null || !billet}
            >
              {copie ? "Billet copié" : "Copier le billet"}
            </button>
          </div>
        </>
      );
    }
    return (
      <>
        <div className={`${styles.visuel} ${styles.deux}`}>
          <figure>
            <Billet photons={photons} etats={etatsOriginal} numero={numero} />
            <figcaption>Vrai billet</figcaption>
          </figure>
          <figure>
            {copie ? (
              <Billet
                photons={copie}
                etats={etatsCopie}
                variante="copie"
                numero={numero}
              />
            ) : (
              <span className={styles.vide} />
            )}
            <figcaption>Copie</figcaption>
          </figure>
        </div>
        {resultats ? (
          <div className={styles.verdict}>
            {faux > 0 ? (
              <>
                <p className={styles.rouge}>Faux démasqué.</p>
                <p>
                  <Compteur valeur={String(faux)} />{" "}
                  {faux === 1
                    ? "photon vous a trahi."
                    : "photons vous ont trahi."}
                </p>
              </>
            ) : (
              <>
                <p>Le faux est passé.</p>
                <p>Cela n’arrive qu’environ une fois sur cent.</p>
              </>
            )}
          </div>
        ) : null}
        <div className={styles.commandes}>
          {resultats ? (
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={actions.rejouer}
            >
              Rejouer
            </button>
          ) : (
            <button
              type="button"
              className={`${button.button} ${button.primary}`}
              onClick={actions.verifier}
              disabled={!copie}
            >
              Faire vérifier
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <section ref={sectionRef} id="demo" className={styles.demo}>
      <div className={styles.scene}>
        <div className={styles.tete}>
          <h2 ref={titreRef} className={styles.titre}>
            <em>À vous</em> de jouer
          </h2>
          <p ref={sousTitreRef} className={styles.sousTitre}>
            Émettez un billet, tentez de le copier, et laissez la banque juger
          </p>
        </div>
        <div ref={carrouselRef} className={styles.carrousel}>
          <div className={styles.piste}>
            {ETAPES.map((etape, i) => {
              const d = i - demo.etape;
              const place =
                Math.abs(d) > 1 ? "loin" : d === 0 ? "centre" : "cote";
              return (
                <article
                  key={etape.titre}
                  className={styles.carte}
                  data-place={place}
                  style={{ "--d": d } as CSSProperties}
                  inert={d !== 0}
                  aria-hidden={d !== 0}
                >
                  <h3
                    ref={(el) => {
                      titresEtapesRef.current[i] = el;
                    }}
                    tabIndex={-1}
                  >
                    <span>Étape {i + 1}</span> {etape.titre}
                  </h3>
                  <p className={styles.consigne}>{etape.consigne}</p>
                  {contenu(i)}
                </article>
              );
            })}
            <button
              type="button"
              className={`${commun.fleche} ${styles.precedent}`}
              aria-label="Étape précédente"
              disabled={demo.etape === 0}
              onClick={() => actions.aller(demo.etape - 1)}
            >
              ←
            </button>
            <button
              type="button"
              className={`${commun.fleche} ${styles.suivant}`}
              aria-label="Étape suivante"
              disabled={demo.etape >= demo.atteinte}
              onClick={() => actions.aller(demo.etape + 1)}
            >
              →
            </button>
          </div>
        </div>
      </div>
      <p className={commun.horsEcran} aria-live="polite">
        {demo.annonce}
      </p>
    </section>
  );
}
