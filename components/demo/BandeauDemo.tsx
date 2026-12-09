import { Badge } from "@/components/ui/Badge";
import styles from "./BandeauDemo.module.css";

// On signale ici la bêta et le mode démonstration sur toutes les pages de l'espace client
// Une minute y vaut un jour, comme dans la fonction SQL creer_virement
export function BandeauDemo() {
  return (
    <aside aria-label="Mode démonstration" className={styles.bandeau}>
      <p className={styles.texte}>
        <Badge tone="warning">Bêta</Badge> Mode démonstration&nbsp;: une minute
        pour un jour. Un virement envoyé dans 3 jours part 3 minutes plus tard.
      </p>
    </aside>
  );
}
