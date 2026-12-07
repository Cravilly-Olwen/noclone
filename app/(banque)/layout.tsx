import { BanqueHeader } from "@/components/layout/BanqueHeader";
import { Footer } from "@/components/layout/Footer";
import contenu from "@/components/layout/Contenu.module.css";

// Mise en page de l'espace client (groupe de routes (banque), absent de l'URL).
// Les pages écrivent leur propre <main>, le layout l'entoure d'un simple div.
export default function BanqueLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <BanqueHeader />
      <div className={contenu.contenu}>{children}</div>
      <Footer />
    </>
  );
}
