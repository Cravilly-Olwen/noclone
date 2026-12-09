import Image from "next/image";
import Link from "next/link";
import { BILLET_DE_VITRINE } from "@/lib/billet";
import { Billet } from "./Billet";
import { Laurier } from "./Laurier";
import { sans, serif } from "./polices";
import styles from "./Vitrine.module.css";

// On présente le billet quantique sur l'accueil, dans le style de sa page mais sans animation au défilement
export function Vitrine() {
  return (
    <section
      className={`${styles.vitrine} ${serif.variable} ${sans.variable}`}
      aria-labelledby="titre-billet-quantique"
      data-bleed
    >
      <div className={styles.carte}>
        <div className={styles.art} aria-hidden="true">
          <Image
            className={styles.plaque}
            src="/billet/hero.webp"
            alt=""
            fill
            sizes="(max-width: 860px) 300vw, 115vw"
          />
          <span className={styles.lueur} />
          <Image
            className={`${styles.main} ${styles.mainHaut}`}
            src="/billet/hand-top.webp"
            alt=""
            width={500}
            height={400}
            sizes="(max-width: 860px) 100vw, 37vw"
          />
          <Image
            className={`${styles.main} ${styles.mainBas}`}
            src="/billet/hand-bottom.webp"
            alt=""
            width={516}
            height={444}
            sizes="(max-width: 860px) 100vw, 38vw"
          />
        </div>

        <div className={styles.contenu}>
          <div className={styles.flottant}>
            <Billet
              photons={BILLET_DE_VITRINE}
              etats={BILLET_DE_VITRINE.map(() => "visible")}
              className={styles.billet}
            />
          </div>
          <p className={styles.badge}>
            <Laurier />
            <span>
              Protégé par
              <br />
              la physique
            </span>
            <Laurier retourne />
          </p>
          <h2 id="titre-billet-quantique" className={styles.titre}>
            Un billet fait de lumière
          </h2>
          <p className={styles.texte}>
            Seize photons, un secret que seule la banque connaît, et une loi de
            la physique qui interdit de les copier. Essayez de contrefaire notre
            billet, la banque vous démasquera.
          </p>
          <Link className={styles.bouton} href="/billet-quantique">
            Essayez de le copier
          </Link>
        </div>
      </div>
    </section>
  );
}
