import { sans, serif } from "@/components/billet/polices";

// On garde ces pages sans l'en-tête ni le pied de page du site, chacune apporte les siens
export default function ExperienceLayout({ children }: LayoutProps<"/">) {
  return <div className={`${serif.variable} ${sans.variable}`}>{children}</div>;
}
