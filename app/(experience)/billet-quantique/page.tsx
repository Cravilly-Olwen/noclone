import type { Metadata } from "next";
import { ExperienceBillet } from "@/components/billet/ExperienceBillet";

export const metadata: Metadata = {
  title: "Billet quantique",
  description:
    "Le démonstrateur du billet quantique de Noclone, une banque fictive. Seize photons que personne ne peut copier.",
};

export default function PageBilletQuantique() {
  return <ExperienceBillet />;
}
