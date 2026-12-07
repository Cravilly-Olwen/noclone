import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import styles from "./layout.module.css";

// Mise en page des pages publiques (groupe de routes (vitrine), absent de l'URL) :
// le header et le footer communs, autour du contenu de la page.
export default function VitrineLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Header />
      <main className={styles.main}>{children}</main>
      <Footer />
    </>
  );
}
