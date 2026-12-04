import Image from "next/image";
import Link from "next/link";
import button from "@/components/ui/Button.module.css";
import cartes from "@/public/img/cartes-noclone.jpg";
import styles from "./page.module.css";

export default function Accueil() {
  return (
    <section className={styles.hero} aria-labelledby="titre-accueil">
      <div className={styles.heroTexte}>
        <p className={styles.surtitre}>Banque fictive · projet étudiant</p>
        <h1 id="titre-accueil">Copiez-nous. Vous n&apos;y arriverez pas.</h1>
        <p className={styles.intro}>
          Noclone est une banque en ligne dont chaque protection répond à une
          arnaque précise : délai de sécurité sur les virements, coffre à
          retardement, code de détresse et connexion par passkey, sans mot de
          passe à voler.
        </p>
        <div className={styles.actions}>
          <Link
            href="/inscription"
            className={`${button.button} ${button.primary}`}
          >
            Ouvrir un compte
          </Link>
          <Link
            href="#protections"
            className={`${button.button} ${button.secondary}`}
          >
            Voir les protections
          </Link>
        </div>
      </div>
      <Image
        src={cartes}
        alt="Les cartes Noclone alignées en diagonale sur fond noir, de la carte noire à la carte en verre givré."
        className={styles.heroImage}
        priority
        sizes="(max-width: 768px) 100vw, 45vw"
      />
    </section>
  );
}
