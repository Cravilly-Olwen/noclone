"use client";

import { useRef, type CSSProperties, type PointerEvent } from "react";
import { angle, type Photon } from "@/lib/billet";
import styles from "./Billet.module.css";

export type EtatPhoton = "cache" | "visible" | "juste" | "faux";

type Props = {
  photons: Photon[];
  etats?: EtatPhoton[];
  variante?: "original" | "copie";
  numero?: string;
  className?: string;
};

// On dessine une rosace de guillochage avec des ellipses tournées autour du même centre
function Rosace({
  branches,
  rx,
  ry,
}: {
  branches: number;
  rx: number;
  ry: number;
}) {
  return (
    <g>
      {Array.from({ length: branches }, (_, i) => (
        <ellipse
          key={i}
          cx="50"
          cy="50"
          rx={rx}
          ry={ry}
          transform={`rotate(${(i * 180) / branches} 50 50)`}
        />
      ))}
    </g>
  );
}

export function Billet({
  photons,
  etats,
  variante = "original",
  numero = "NC 1983 0000 0001",
  className,
}: Props) {
  const billetRef = useRef<HTMLDivElement>(null);

  // On incline le billet sous le pointeur, et le fil holographique change de couleur
  function incliner(evenement: PointerEvent<HTMLDivElement>) {
    const billet = billetRef.current;
    if (!billet || evenement.pointerType !== "mouse") return;
    const cadre = billet.getBoundingClientRect();
    const x = (evenement.clientX - cadre.left) / cadre.width - 0.5;
    const y = (evenement.clientY - cadre.top) / cadre.height - 0.5;
    billet.style.setProperty("--incl-x", String(x));
    billet.style.setProperty("--incl-y", String(y));
  }

  function redresser() {
    billetRef.current?.style.setProperty("--incl-x", "0");
    billetRef.current?.style.setProperty("--incl-y", "0");
  }

  const description = etats?.some((etat) => etat === "juste" || etat === "faux")
    ? `${etats.filter((etat) => etat === "juste").length} photons justes sur ${photons.length}`
    : `${photons.length} photons`;

  return (
    <div
      ref={billetRef}
      className={`${styles.billet} ${styles[variante]} ${className ?? ""}`}
      onPointerMove={incliner}
      onPointerLeave={redresser}
      role="img"
      aria-label={`Billet Noclone de 100, ${variante === "copie" ? "copie" : "original"}, numéro ${numero}, ${description}`}
    >
      <div className={styles.surface} aria-hidden="true">
        <svg className={styles.guillochage} viewBox="0 0 100 100">
          <Rosace branches={18} rx={46} ry={14} />
          <Rosace branches={12} rx={30} ry={9} />
        </svg>
        <svg
          className={`${styles.guillochage} ${styles.petite}`}
          viewBox="0 0 100 100"
        >
          <Rosace branches={14} rx={44} ry={18} />
        </svg>

        <span className={styles.fil} />

        <p className={styles.marque}>
          <span className={styles.point} />
          NOCLONE
        </p>
        <p className={styles.valeur}>100</p>
        <p className={styles.numero}>{numero}</p>
        <p className={styles.devise}>
          Copiez-nous. Vous n&rsquo;y arriverez pas.
        </p>

        <ol className={styles.photons}>
          {photons.map((photon, i) => {
            const etat = etats?.[i] ?? "cache";
            return (
              <li
                key={i}
                className={`${styles.photon} ${styles[etat]}`}
                style={{ "--angle": `${-angle(photon)}deg` } as CSSProperties}
              >
                <span className={styles.trait} />
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
