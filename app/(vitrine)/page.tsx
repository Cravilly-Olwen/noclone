import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { Vitrine } from "@/components/billet/Vitrine";
import { Badge } from "@/components/ui/Badge";
import button from "@/components/ui/Button.module.css";
import cartes from "@/public/img/cartes-noclone.jpg";
import styles from "./page.module.css";

// Page d'accueil publique de Noclone.
// Elle présente chaque protection face à l'arnaque qu'elle déjoue, puis renvoie vers l'inscription.
// Composant serveur : la page est statique, elle n'a besoin ni d'état ni du navigateur.
export default function Accueil() {
  return (
    <>
      {/* Hero : la photo des cartes en fond, comme la couverture du PDF de proposition.
          data-bleed le laisse prendre toute la largeur (voir layout.module.css). */}
      <section
        className={styles.hero}
        aria-labelledby="titre-accueil"
        data-bleed
      >
        <div className={styles.heroFond}>
          {/* import statique : Next connaît la taille de la photo et la sert optimisée */}
          <Image
            src={cartes}
            alt="Les cartes Noclone alignées en diagonale sur fond noir, de la carte noire à la carte en verre givré."
            fill
            priority
            sizes="(max-width: 960px) 100vw, 65vw"
            className={styles.heroImage}
          />
        </div>
        <div className={styles.heroTexte}>
          <h1 id="titre-accueil">Copiez-nous. Vous n&apos;y arriverez pas.</h1>
          <p className={styles.lead}>
            Une banque en ligne où chaque protection déjoue une arnaque précise.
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
      </section>

      {/* On met en valeur le billet quantique juste après le héros */}
      <Vitrine />

      {/* Sommaire : une ligne par protection, avec l'arnaque en face. Chaque ligne mène à son chapitre. */}
      <section
        id="protections"
        className={styles.section}
        aria-labelledby="titre-protections"
      >
        <h2 id="titre-protections">Une protection pour chaque arnaque</h2>
        {/* la classe de couleur de chaque ligne colore son numéro, comme sa carte dans le PDF */}
        <ol className={styles.sommaire}>
          <li className={styles.cobalt}>
            <a href="#delai">
              <span className={styles.nom}>Délai de sécurité</span>
              <span className={styles.arnaque}>
                L&apos;arnaque : un faux conseiller vous presse de virer votre
                argent.
              </span>
            </a>
          </li>
          <li className={styles.emerald}>
            <a href="#coffre">
              <span className={styles.nom}>Coffre à retardement</span>
              <span className={styles.arnaque}>
                L&apos;arnaque : un pirate prend le contrôle de votre compte.
              </span>
            </a>
          </li>
          <li className={styles.cherry}>
            <a href="#detresse">
              <span className={styles.nom}>Code de détresse</span>
              <span className={styles.arnaque}>
                L&apos;arnaque : quelqu&apos;un vous force à ouvrir
                l&apos;application.
              </span>
            </a>
          </li>
          <li className={styles.lavender}>
            <a href="#check">
              <span className={styles.nom}>Le Check</span>
              <span className={styles.arnaque}>
                L&apos;arnaque : le compte Instagram d&apos;un ami est piraté et
                vous réclame de l&apos;argent.
              </span>
            </a>
          </li>
          {/* On colore le numéro avec le rouge de la page du billet */}
          <li style={{ "--accent": "#e3241a" } as CSSProperties}>
            <Link href="/billet-quantique">
              <span className={styles.nom}>Billet quantique</span>
              <span className={styles.arnaque}>
                L&apos;arnaque : un faussaire copie un billet.
              </span>
            </Link>
          </li>
        </ol>
      </section>

      {/* Les quatre chapitres suivent le même plan : le récit, un aperçu de l'application, les trois étapes */}
      <section
        id="delai"
        className={`${styles.chapitre} ${styles.cobalt}`}
        aria-labelledby="titre-delai"
      >
        <div className={styles.chapitreTexte}>
          <h2 id="titre-delai">Le délai de sécurité</h2>
          <p className={styles.intro}>
            Le faux conseiller compte sur la panique : il faut virer
            l&apos;argent tout de suite. Chez Noclone, rien ne part tout de
            suite vers un inconnu.
          </p>
        </div>
        {/* aperçu décoratif aux données inventées : caché aux lecteurs d'écran, le texte dit déjà tout */}
        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Virement à &ldquo; Conseiller Sécurité Officiel &rdquo;</span>
            <Badge tone="warning">En attente</Badge>
          </div>
          <p className={styles.montant}>4 999,99 $</p>
          <p className={styles.rebours}>Part dans 23 h 41 min</p>
          <p className={styles.message}>Largement le temps de raccrocher.</p>
          <span className={`${button.button} ${button.danger}`}>
            Annuler le virement
          </span>
        </div>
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
      </section>

      <section
        id="coffre"
        className={`${styles.chapitre} ${styles.emerald}`}
        aria-labelledby="titre-coffre"
      >
        <div className={styles.chapitreTexte}>
          <h2 id="titre-coffre">Le coffre à retardement</h2>
          <p className={styles.intro}>
            Un pirate qui prend votre compte veut le vider avant que vous ne
            remarquiez quoi que ce soit. Votre épargne, elle, ne bouge pas si
            vite.
          </p>
        </div>
        {/* aperçu décoratif aux données inventées : caché aux lecteurs d'écran, le texte dit déjà tout */}
        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Coffre &ldquo; Voyage au Japon &rdquo;</span>
            <Badge tone="success">Verrouillé</Badge>
          </div>
          <p className={styles.montant}>12 400,00 $</p>
          <p className={styles.rebours}>S&apos;ouvre dans 3 j</p>
          <p className={styles.message}>
            Retrait demandé à 3 h 12 du matin depuis un appareil inconnu.
          </p>
          <span className={`${button.button} ${button.secondary}`}>
            Annuler la demande
          </span>
        </div>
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
      </section>

      <section
        id="detresse"
        className={`${styles.chapitre} ${styles.cherry}`}
        aria-labelledby="titre-detresse"
      >
        <div className={styles.chapitreTexte}>
          <h2 id="titre-detresse">Le code de détresse</h2>
          <p className={styles.intro}>
            Quelqu&apos;un vous force à ouvrir l&apos;application et à faire un
            virement. Vous obéissez, mais avec un autre code.
          </p>
        </div>
        {/* aperçu décoratif aux données inventées : caché aux lecteurs d'écran, le texte dit déjà tout */}
        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Code habituel</span>
            <span className={styles.montant}>8 420,00 $</span>
          </div>
          <div className={styles.apercuLigne}>
            <span>Code de détresse</span>
            <span className={styles.montant}>37,12 $</span>
          </div>
          <p className={styles.message}>
            De quoi offrir un café au voleur. Un petit.
          </p>
        </div>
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
      </section>

      <section
        id="check"
        className={`${styles.chapitre} ${styles.lavender}`}
        aria-labelledby="titre-check"
      >
        <div className={styles.chapitreTexte}>
          <h2 id="titre-check">Le Check</h2>
          <p className={styles.intro}>
            Le compte Instagram d&apos;un ami est piraté, et &ldquo; il &rdquo;
            vous demande de l&apos;argent en urgence. Avec le Check, ce message
            ne vaut plus rien sans son téléphone.
          </p>
        </div>
        {/* aperçu décoratif aux données inventées : caché aux lecteurs d'écran, le texte dit déjà tout */}
        <div className={styles.apercu} aria-hidden="true">
          <div className={styles.apercuLigne}>
            <span>Julie, 40,00 $</span>
            <Badge tone="success">Signée par Julie</Badge>
          </div>
          <p className={styles.message}>
            &ldquo; Ma part de la pizza à l&apos;ananas. Je maintiens que
            c&apos;était bon. &rdquo;
          </p>
          <div className={styles.apercuLigne}>
            <span>&ldquo; Julie &rdquo;, 600,00 $</span>
            <Badge tone="danger">Non signée</Badge>
          </div>
          <p className={styles.message}>
            &ldquo; Coincée à Bali, mon téléphone est tombé dans un volcan,
            envoie vite stp &rdquo;
          </p>
        </div>
        <ol className={styles.etapes}>
          <li>
            <h3>Vous vous checkez en personne</h3>
            <p>
              Une seule fois, téléphones côte à côte : vous savez que c&apos;est
              vraiment lui.
            </p>
          </li>
          <li>
            <h3>Chaque demande est signée</h3>
            <p>
              Une demande d&apos;argent envoyée sur Instagram ou Snapchat porte
              la signature du téléphone de son auteur.
            </p>
          </li>
          <li>
            <h3>Un compte piraté ne peut rien réclamer</h3>
            <p>
              Sans la bonne signature, Noclone vous prévient avant que vous ne
              payiez.
            </p>
          </li>
        </ol>
      </section>

      <section
        className={`${styles.section} ${styles.passkey}`}
        aria-labelledby="titre-passkey"
      >
        <div className={styles.chapitreTexte}>
          <h2 id="titre-passkey">Pas de mot de passe, rien à voler</h2>
          <p className={styles.intro}>
            Vous vous connectez avec votre empreinte, votre visage ou avec votre
            appareil directement.
            <br /> Un pirate qui vous appelle ne peut rien vous faire dicter.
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

      {/* Bande finale : on termine sur l'action principale de la page */}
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
