import os from "node:os";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Tests de bout en bout du site, lancés à la main avec npm run test:e2e.
// Chaque exécution ouvre de vrais comptes de test, c'est pourquoi ils ne tournent pas dans la CI.
// On vise le site en ligne par défaut, ou une autre adresse donnée par NOCLONE_URL.
export default defineConfig({
  testDir: "./tests",
  // On garde les traces hors du dépôt
  outputDir: path.join(os.tmpdir(), "noclone-tests"),
  timeout: 60_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.NOCLONE_URL ?? "https://noclone-fawn.vercel.app",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      // Les pages publiques, l'historique, les virements, les coffres, le code de détresse, le billet quantique et Quittes tournent aussi dans WebKit, comme sur un iPhone
      name: "iphone",
      use: { ...devices["iPhone 13"] },
      testMatch: [
        "pages.spec.ts",
        "historique.spec.ts",
        "virements.spec.ts",
        "coffre.spec.ts",
        "detresse.spec.ts",
        "billet.spec.ts",
        "quittes.spec.ts",
      ],
      grep: /@iphone/,
    },
  ],
});
