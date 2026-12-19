import { Suspense } from "react";
import { BandeauDemo } from "@/components/demo/BandeauDemo";
import { BanqueHeader } from "@/components/layout/BanqueHeader";
import { ConnexionRequise } from "@/components/layout/ConnexionRequise";
import { Footer } from "@/components/layout/Footer";
import contenu from "@/components/layout/Contenu.module.css";

// Mise en page de l'espace client (groupe de routes (banque), absent de l'URL).
// Les pages écrivent leur propre <main>, le layout l'entoure d'un simple div.
// Sans session, ConnexionRequise renvoie vers la connexion avant d'afficher quoi que ce soit.
export default function BanqueLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {/* L'adresse d'un compte n'est connue qu'à la requête, on lit donc le chemin sous Suspense */}
      {/* Le repli reste vide, car ConnexionRequise cache déjà la page avant la session */}
      <Suspense fallback={null}>
        <ConnexionRequise>
          <BanqueHeader />
          <BandeauDemo />
          <div className={contenu.contenu}>{children}</div>
        </ConnexionRequise>
      </Suspense>
      <Footer />
    </>
  );
}
