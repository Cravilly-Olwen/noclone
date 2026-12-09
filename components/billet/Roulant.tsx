import type { ReactNode } from "react";
import styles from "./Roulant.module.css";

// On double le libellé pour qu'il roule au survol, la copie reste muette pour les lecteurs d'écran
export function Roulant({ children }: { children: ReactNode }) {
  return (
    <span className={styles.roulant}>
      <span>{children}</span>
      <span aria-hidden="true">{children}</span>
    </span>
  );
}
