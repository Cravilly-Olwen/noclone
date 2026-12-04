import Image from "next/image";
import Link from "next/link";
import button from "@/components/ui/Button.module.css";
import cartes from "@/public/img/cartes-noclone.jpg";
import styles from "./page.module.css";

export default function Accueil() {
  return (
    <>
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

      <section
        id="protections"
        className={styles.section}
        aria-labelledby="titre-protections"
      >
        <h2 id="titre-protections">Une protection pour chaque arnaque</h2>
        <p className={styles.intro}>
          Aucune banque ne propose, à notre connaissance, l&apos;ensemble de ces
          protections.
        </p>
        <ul className={styles.protections}>
          <li
            className={styles.protection}
            style={{ borderTopColor: "var(--cobalt)" }}
          >
            <p className={styles.arnaque}>
              L&apos;arnaque : un faux conseiller vous presse de virer votre
              argent.
            </p>
            <h3>Délai de sécurité</h3>
            <p>
              Un virement vers un nouveau bénéficiaire part avec un délai. Tant
              qu&apos;il court, vous pouvez l&apos;annuler.
            </p>
          </li>
          <li
            className={styles.protection}
            style={{ borderTopColor: "var(--emerald)" }}
          >
            <p className={styles.arnaque}>
              L&apos;arnaque : un pirate prend le contrôle de votre compte.
            </p>
            <h3>Coffre à retardement</h3>
            <p>
              Votre épargne dort dans un coffre qui ne s&apos;ouvre
              qu&apos;après un délai : le pirate n&apos;a pas le temps de la
              vider.
            </p>
          </li>
          <li
            className={styles.protection}
            style={{ borderTopColor: "var(--cherry)" }}
          >
            <p className={styles.arnaque}>
              L&apos;arnaque : quelqu&apos;un vous force à ouvrir
              l&apos;application.
            </p>
            <h3>Code de détresse</h3>
            <p>
              Un code de détresse ouvre un faux compte presque vide, impossible
              à distinguer du vrai.
            </p>
          </li>
          <li
            className={styles.protection}
            style={{ borderTopColor: "var(--lavender)" }}
          >
            <p className={styles.arnaque}>
              L&apos;arnaque : le compte Instagram d&apos;un ami est piraté et
              vous réclame de l&apos;argent.
            </p>
            <h3>Le Check</h3>
            <p>
              Vérifiés une fois en personne, vos amis signent chaque demande
              avec leur téléphone. Un compte piraté ne peut plus rien réclamer.
            </p>
          </li>
        </ul>
      </section>
    </>
  );
}
