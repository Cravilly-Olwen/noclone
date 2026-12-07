import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import contenu from "@/components/layout/Contenu.module.css";

// Mise en page de la connexion et de l'inscription (groupe de routes (auth), absent de l'URL).
// Même header public que la vitrine, et les styles communs des pages de l'application.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Header />
      <div className={contenu.contenu}>{children}</div>
      <Footer />
    </>
  );
}
