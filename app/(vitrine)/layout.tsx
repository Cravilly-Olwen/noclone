import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import styles from "./layout.module.css";

export default function VitrineLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Header />
      <main className={styles.main}>{children}</main>
      <Footer />
    </>
  );
}
