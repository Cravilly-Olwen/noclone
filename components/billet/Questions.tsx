"use client";

import { useState, type CSSProperties } from "react";
import { decalageBoucle } from "./animation";
import commun from "./commun.module.css";
import styles from "./Questions.module.css";

const QUESTIONS = [
  {
    question: "Et si le faussaire lit deux fois le même photon ?",
    reponse:
      "Après la première lecture, le photon est déjà abîmé. La deuxième ne lit que ce qu’il en reste.",
  },
  {
    question: "Pourquoi seize photons ?",
    reponse:
      "Chaque photon trahit un faux une fois sur quatre. Avec seize, un faux ne passe qu’environ une fois sur cent. Avec cinquante, ce serait moins d’une fois sur un million.",
  },
  {
    question: "Ce billet existe-t-il vraiment ?",
    reponse:
      "Pas encore. Il faudrait garder des états quantiques intacts dans un billet, et personne ne sait encore le faire. Chez Noclone, on applique déjà la même idée à vos accès.",
  },
  {
    question: "D’où vient le hasard ?",
    reponse:
      "De l’Université nationale australienne, qui mesure les fluctuations du vide avec un laser. Si son service ne répond pas, le site passe à un générateur de secours et l’affiche.",
  },
];

// On reprend les témoignages du modèle, sans défilement automatique
export function Questions() {
  const [active, setActive] = useState(0);
  const n = QUESTIONS.length;

  return (
    <section className={styles.questions} aria-labelledby="titre-questions">
      <header className={commun.tete}>
        <h2
          id="titre-questions"
          className={`${commun.titre} ${commun.titreGrand}`}
        >
          Les questions <em>qu’on nous</em> pose
        </h2>
        <p>Et ce que nous y répondons</p>
      </header>
      <div className={styles.scene}>
        {QUESTIONS.map((q, i) => {
          const d = decalageBoucle(i, active, n);
          return (
            <figure
              key={q.question}
              className={styles.question}
              data-centre={d === 0 ? "" : undefined}
              style={{ "--d": d } as CSSProperties}
              aria-hidden={d !== 0}
              inert={d !== 0}
            >
              <div className={styles.panneau} aria-hidden="true">
                <span>?</span>
              </div>
              <div className={styles.corps}>
                <h3>{q.question}</h3>
                <figcaption>{q.reponse}</figcaption>
                <span className={styles.marque} aria-hidden="true">
                  QUESTION {String(i + 1).padStart(2, "0")}
                </span>
              </div>
            </figure>
          );
        })}
        <button
          type="button"
          className={`${commun.fleche} ${styles.precedent}`}
          aria-label="Question précédente"
          onClick={() => setActive((active - 1 + n) % n)}
        >
          ←
        </button>
        <button
          type="button"
          className={`${commun.fleche} ${styles.suivant}`}
          aria-label="Question suivante"
          onClick={() => setActive((active + 1) % n)}
        >
          →
        </button>
      </div>
      <div className={styles.points}>
        {QUESTIONS.map((q, i) => (
          <button
            key={q.question}
            type="button"
            aria-label={`Question ${i + 1}, ${q.question}`}
            aria-current={i === active ? "true" : undefined}
            onClick={() => setActive(i)}
          />
        ))}
      </div>
      <p className={commun.horsEcran} aria-live="polite">
        {`Question ${active + 1} sur ${n}. ${QUESTIONS[active].question}`}
      </p>
    </section>
  );
}
