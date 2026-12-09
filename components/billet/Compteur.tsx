import commun from "./commun.module.css";
import styles from "./Compteur.module.css";

const CHIFFRES = "0123456789";

// On fait rouler chaque caractère sur sa colonne, le texte réel reste lisible par les lecteurs d'écran
export function Compteur({
  valeur,
  alphabet = CHIFFRES,
}: {
  valeur: string;
  alphabet?: string;
}) {
  return (
    <span className={styles.compteur}>
      <span className={commun.horsEcran}>{valeur}</span>
      <span className={styles.colonnes} aria-hidden="true">
        {valeur.split("").map((caractere, i) => {
          const rang = alphabet.indexOf(caractere);
          if (rang < 0) {
            return (
              <span key={i} className={styles.fixe}>
                {caractere}
              </span>
            );
          }
          return (
            <span key={i} className={styles.colonne}>
              <span
                style={{
                  transform: `translateY(${(-rang * 100) / alphabet.length}%)`,
                }}
              >
                {alphabet.split("").map((signe) => (
                  <span key={signe}>{signe}</span>
                ))}
              </span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
