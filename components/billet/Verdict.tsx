import type { Filtre } from "@/lib/billet";
import type { Demonstration } from "./demonstration";
import styles from "./Verdict.module.css";

const NOMS: Record<Filtre, string> = { droit: "droit", penche: "penché" };
const SIGNES: Record<Filtre, string> = { droit: "+", penche: "×" };

// On reprend le mur de clients du modèle, avec une tuile par photon
export function Verdict({ demo }: { demo: Demonstration }) {
  const { billet, resultats } = demo;

  return (
    <section className={styles.verdict} aria-labelledby="titre-verdict">
      <h2 id="titre-verdict" className={styles.tete}>
        Le verdict,
        <br />
        photon par photon
      </h2>
      <ol className={styles.grille}>
        {Array.from({ length: 16 }, (_, i) => {
          const juste = resultats?.[i];
          if (!billet || !resultats) {
            return (
              <li
                key={i}
                className={styles.tuile}
                style={{ transitionDelay: `${(i % 8) * 40}ms` }}
              >
                <span className={styles.attente} aria-hidden="true">
                  ?
                </span>
                <span className={styles.rang}>
                  {String(i + 1).padStart(2, "0")}
                </span>
              </li>
            );
          }
          const banque = billet.photons[i].filtre;
          const faussaire = demo.filtres[i];
          return (
            <li
              key={i}
              className={`${styles.tuile} ${styles.revelee} ${juste ? styles.juste : styles.faux}`}
              style={{ animationDelay: `${(i % 8) * 40}ms` }}
            >
              <span className={styles.rang}>
                {String(i + 1).padStart(2, "0")}
              </span>
              <span className={styles.ligne}>
                <span className={styles.signe} aria-hidden="true">
                  {SIGNES[banque]}
                </span>
                Banque, {NOMS[banque]}
              </span>
              <span className={styles.ligne}>
                <span className={styles.signe} aria-hidden="true">
                  {SIGNES[faussaire]}
                </span>
                Faussaire, {NOMS[faussaire]}
              </span>
              <strong>{juste ? "Juste" : "Faux"}</strong>
            </li>
          );
        })}
      </ol>
      <p className={styles.note}>
        {resultats
          ? "En vert, les photons que le faussaire a bien recopiés. En rouge, ceux qui l’ont trahi."
          : "Les tuiles se dévoilent quand la banque a vérifié la copie."}
      </p>
    </section>
  );
}
