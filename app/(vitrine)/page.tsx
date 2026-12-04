import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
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
        className={`${styles.section} ${styles.orange}`}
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

      <section
        className={`${styles.section} ${styles.cobalt} ${styles.split}`}
        aria-labelledby="titre-delai"
      >
        <div className={styles.splitTexte}>
          <h2 id="titre-delai">Le délai de sécurité</h2>
          <p className={styles.intro}>
            Le faux conseiller compte sur la panique : il faut virer
            l&apos;argent tout de suite. Chez Noclone, rien ne part tout de
            suite vers un inconnu.
          </p>
          <ol className={styles.etapes}>
            <li>
              <h3>Vous ajoutez un bénéficiaire</h3>
              <p>Le premier virement vers lui est mis en attente.</p>
            </li>
            <li>
              <h3>Le compte à rebours démarre</h3>
              <p>
                Vous voyez le temps restant, et nous vous prévenons sur votre
                téléphone.
              </p>
            </li>
            <li>
              <h3>Vous pouvez annuler</h3>
              <p>
                Une fois l&apos;appel terminé et le calme revenu, un seul clic
                suffit à garder votre argent.
              </p>
            </li>
          </ol>
        </div>

        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Virement à Jean ?</span>
            <Badge tone="warning">En attente</Badge>
          </div>
          <p className={styles.montant}>250,00 $</p>
          <p className={styles.rebours}>Part dans 23 h 41 min</p>
          <span className={`${button.button} ${button.danger}`}>
            Annuler le virement
          </span>
        </div>
      </section>

      <section
        className={`${styles.section} ${styles.emerald} ${styles.split}`}
        aria-labelledby="titre-coffre"
      >
        <div className={styles.splitTexte}>
          <h2 id="titre-coffre">Le coffre à retardement</h2>
          <p className={styles.intro}>
            Un pirate qui prend votre compte veut le vider avant que vous ne
            remarquiez quoi que ce soit. Votre épargne, elle, ne bouge pas si
            vite.
          </p>
          <ol className={styles.etapes}>
            <li>
              <h3>Vous rangez votre épargne</h3>
              <p>L&apos;argent du coffre est séparé de votre compte courant.</p>
            </li>
            <li>
              <h3>Un retrait prend du temps</h3>
              <p>
                Le coffre ne s&apos;ouvre qu&apos;après un délai de plusieurs
                jours, et vous êtes prévenu dès la demande.
              </p>
            </li>
            <li>
              <h3>Le pirate repart les mains vides</h3>
              <p>
                Vous avez largement le temps d&apos;annuler la demande et de
                reprendre la main sur votre compte.
              </p>
            </li>
          </ol>
        </div>

        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Coffre épargne</span>
            <Badge tone="success">Verrouillé</Badge>
          </div>
          <p className={styles.montant}>12 400,00 $</p>
          <p className={styles.rebours}>
            Retrait demandé · s&apos;ouvre dans 3 j
          </p>
          <span className={`${button.button} ${button.secondary}`}>
            Annuler la demande
          </span>
        </div>
      </section>

      <section
        className={`${styles.section} ${styles.cherry} ${styles.split}`}
        aria-labelledby="titre-detresse"
      >
        <div className={styles.splitTexte}>
          <h2 id="titre-detresse">Le code de détresse</h2>
          <p className={styles.intro}>
            Quelqu&apos;un vous force à ouvrir l&apos;application et à faire un
            virement. Vous obéissez, mais avec un autre code.
          </p>
          <ol className={styles.etapes}>
            <li>
              <h3>Vous choisissez un second code</h3>
              <p>Il ne sert qu&apos;en cas de menace.</p>
            </li>
            <li>
              <h3>Vous le tapez sous la contrainte</h3>
              <p>À la place de votre code habituel, sans geste suspect.</p>
            </li>
            <li>
              <h3>Un faux compte s&apos;ouvre</h3>
              <p>
                Presque vide, il ressemble en tout point au vrai. Rien à
                l&apos;écran ne trahit la différence.
              </p>
            </li>
          </ol>
        </div>

        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span className={styles.rebours}>Code habituel</span>
            <span className={styles.montant}>8 420,00 $</span>
          </div>
          <div className={styles.apercuLigne}>
            <span className={styles.rebours}>Code de détresse</span>
            <span className={styles.montant}>37,12 $</span>
          </div>
        </div>
      </section>

      <section
        className={`${styles.section} ${styles.lagoon} ${styles.split}`}
        aria-labelledby="titre-passkey"
      >
        <div className={styles.splitTexte}>
          <p className={styles.surtitre}>Connexion par passkey</p>
          <h2 id="titre-passkey">Pas de mot de passe, rien à voler</h2>
          <p className={styles.intro}>
            Vous vous connectez avec votre empreinte, votre visage ou avec votre
            appareil directement. Un pirate qui vous appelle ne peut rien vous
            faire dicter.
          </p>
        </div>
        <ol className={styles.etapes}>
          <li>
            <h3>Aucun secret partagé</h3>
            <p>
              Noclone ne garde qu&apos;une clé publique. Une fuite de notre base
              ne livre aucun identifiant utilisable.
            </p>
          </li>
          <li>
            <h3>La clé reste sur votre appareil</h3>
            <p>
              La clé privée ne quitte jamais votre téléphone ou votre
              ordinateur. Personne ne peut vous la demander.
            </p>
          </li>
          <li>
            <h3>Un faux site n&apos;obtient rien</h3>
            <p>
              La passkey est liée à l&apos;adresse de Noclone. Sur un site
              d&apos;hameçonnage, elle ne se déclenche tout simplement pas.
            </p>
          </li>
        </ol>
      </section>

      <section
        className={`${styles.section} ${styles.lavender}`}
        aria-labelledby="titre-billet"
      >
        <p className={styles.surtitre}>Démonstrateur</p>
        <h2 id="titre-billet">Le billet quantique</h2>
        <p className={styles.intro}>
          Notre nom vient du théorème de non-clonage : en physique quantique, on
          ne peut pas copier parfaitement un état inconnu. Le démonstrateur
          fabrique un billet à partir de vrais nombres quantiques et montre
          comment un faussaire se fait repérer.
        </p>
        <div className={styles.actions}>
          <Link
            href="/billet-quantique"
            className={`${button.button} ${button.secondary}`}
          >
            Essayer le démonstrateur
          </Link>
        </div>
      </section>

      <section className={styles.final} aria-labelledby="titre-final">
        <h2 id="titre-final">Votre compte, impossible à copier</h2>
        <p className={styles.intro}>
          Ouvrez un compte fictif en quelques secondes, sans mot de passe.
        </p>
        <div className={styles.actions}>
          <Link
            href="/inscription"
            className={`${button.button} ${button.primary}`}
          >
            Ouvrir un compte
          </Link>
        </div>
      </section>
    </>
  );
}
