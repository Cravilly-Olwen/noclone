import button from "@/components/ui/Button.module.css";
import commun from "./commun.module.css";
import { Roulant } from "./Roulant";
import styles from "./Notions.module.css";

const NOTIONS = [
  {
    titre: "Photon",
    texte: "Un grain de lumière. Son orientation porte un 0 ou un 1.",
    apercu: "photon",
  },
  {
    titre: "Filtre droit",
    texte:
      "Il lit sans erreur les photons verticaux et horizontaux. Les photons en diagonale, il les lit au hasard.",
    apercu: "droit",
  },
  {
    titre: "Filtre penché",
    texte:
      "C’est l’inverse. Il lit sans erreur les photons en diagonale, et au hasard les autres.",
    apercu: "penche",
  },
  {
    titre: "Non-clonage",
    texte:
      "En physique quantique, on ne peut pas copier un état qu’on ne connaît pas. C’est la loi qui protège le billet, et celle qui a donné son nom à Noclone.",
    apercu: "clonage",
  },
] as const;

// On fait passer quatre photons dans un filtre, ceux qui ne lui correspondent pas ressortent au hasard
function ApercuFiltre({ penche }: { penche: boolean }) {
  return (
    <div className={`${styles.scene} ${penche ? styles.penche : ""}`}>
      <span className={styles.filtre} />
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={`${styles.voyageur} ${i % 2 ? styles.diagonal : ""}`}
          style={{ animationDelay: `${i * 0.6}s` }}
        >
          <span className={styles.trait} />
        </span>
      ))}
    </div>
  );
}

function Apercu({ genre }: { genre: (typeof NOTIONS)[number]["apercu"] }) {
  if (genre === "photon") {
    return (
      <div className={styles.scene}>
        <span className={styles.photon}>
          <span className={styles.trait} />
        </span>
      </div>
    );
  }
  if (genre === "clonage") {
    return (
      <div className={`${styles.scene} ${styles.clonage}`}>
        <span className={styles.original} />
        <span className={styles.lecture} />
        <span className={styles.copie} />
      </div>
    );
  }
  return <ApercuFiltre penche={genre === "penche"} />;
}

export function Notions() {
  return (
    <section className={styles.notions}>
      <header className={commun.tete}>
        <h2 className={`${commun.titre} ${commun.titreGrand}`}>
          <em>Les</em> notions
        </h2>
        <p>Quatre idées suffisent pour comprendre le billet</p>
      </header>
      <div className={styles.rangees}>
        {NOTIONS.map((notion, i) => (
          <article key={notion.titre} className={styles.rangee}>
            <div className={styles.titreRangee}>
              <span>({String(i + 1).padStart(2, "0")})</span>
              <h3>{notion.titre}</h3>
            </div>
            <p className={styles.texte}>{notion.texte}</p>
            <div className={styles.apercu} aria-hidden="true">
              <Apercu genre={notion.apercu} />
            </div>
          </article>
        ))}
      </div>
      <a
        className={`${button.button} ${button.primary} ${styles.essayer}`}
        href="#demo"
      >
        <Roulant>Essayer la démo</Roulant>
      </a>
    </section>
  );
}
