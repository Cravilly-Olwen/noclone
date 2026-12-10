import type { Metadata } from "next";
import { sans, serif } from "@/components/billet/polices";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Noclone, la banque fictive conçue contre la fraude",
    template: "%s - Noclone",
  },
  description:
    "Banque en ligne fictive conçue contre la fraude : délai de sécurité, coffre à retardement, code de détresse, passkeys et billet quantique. Projet étudiant 8WEB101, UQAC.",
  icons: "/icon.svg",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // On donne à tout le site les deux polices du billet quantique
    <html lang="fr-FR" className={`${serif.variable} ${sans.variable}`}>
      <body>{children}</body>
    </html>
  );
}
