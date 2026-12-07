import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Noclone, la banque fictive conçue contre la fraude",
    template: "%s · Noclone",
  },
  description:
    "Banque en ligne fictive conçue contre la fraude : délai de sécurité, coffre à retardement, code de détresse, passkeys et billet quantique. Projet étudiant 8WEB101, UQAC.",
  icons: "/icon.svg",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr-FR">
      <body>{children}</body>
    </html>
  );
}
