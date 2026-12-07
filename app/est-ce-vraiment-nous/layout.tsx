import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import contenu from "@/components/layout/Contenu.module.css";

// Mise en page de « Est-ce vraiment nous ? ». La page est ouverte pendant un appel,
// connecté ou non : elle garde le header public plutôt que celui de l'espace client.
export default function EstCeVraimentNousLayout({
  children,
}: LayoutProps<"/est-ce-vraiment-nous">) {
  return (
    <>
      <Header />
      <div className={contenu.contenu}>{children}</div>
      <Footer />
    </>
  );
}
