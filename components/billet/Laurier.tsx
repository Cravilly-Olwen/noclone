import styles from "./commun.module.css";

// On dessine une branche de laurier, retournée pour le côté droit
export function Laurier({ retourne = false }: { retourne?: boolean }) {
  return (
    <svg
      className={styles.laurier}
      viewBox="0 0 20 44"
      aria-hidden="true"
      style={retourne ? { transform: "scaleX(-1)" } : undefined}
    >
      <path
        d="M15 42C6 36 3 24 7 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      {[8, 15, 22, 29, 36].map((y, k) => (
        <ellipse
          key={k}
          cx={y > 30 ? 9 + (y - 30) / 3 : 5.6 + k * 0.2}
          cy={y}
          rx="3.2"
          ry="1.4"
          fill="currentColor"
          transform={`rotate(-38 ${6 + k * 0.4} ${y})`}
        />
      ))}
    </svg>
  );
}
