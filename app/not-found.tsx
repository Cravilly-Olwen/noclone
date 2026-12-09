import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import contenu from "@/components/layout/Contenu.module.css";

export const metadata: Metadata = {
  title: "Page introuvable",
};

// On affiche cette page quand l'adresse ne correspond à aucune page du site
export default function PageIntrouvable() {
  return (
    <>
      <Header />
      <div className={contenu.contenu}>
        <main>
          <h1>Page introuvable</h1>
          <p>Cette page n&apos;existe pas ou a été déplacée.</p>
          <Link href="/">Retour à l&apos;accueil</Link>
        </main>
      </div>
      <Footer />
    </>
  );
}
