import localFont from "next/font/local";

// On sert les polices du modèle Crimson Reach depuis le projet, sans aucun appel extérieur
export const serif = localFont({
  src: [
    {
      path: "./polices/stix-two-text-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./polices/stix-two-text-latin-400-italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--police-serif",
  adjustFontFallback: "Times New Roman",
});

export const sans = localFont({
  src: [
    {
      path: "./polices/geist-latin-400-normal.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./polices/geist-latin-500-normal.woff2",
      weight: "500",
      style: "normal",
    },
  ],
  variable: "--police-sans",
});
