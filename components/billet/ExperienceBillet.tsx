"use client";

import { useRef } from "react";
import { Chiffres } from "./Chiffres";
import commun from "./commun.module.css";
import { Demo } from "./Demo";
import { useDemonstration } from "./demonstration";
import { Fin } from "./Fin";
import { Hero } from "./Hero";
import { Manifeste } from "./Manifeste";
import { Menu } from "./Menu";
import { Notions } from "./Notions";
import { Parcours } from "./Parcours";
import { Questions } from "./Questions";
import { Verdict } from "./Verdict";

// On assemble ici la page du billet quantique dans le style du modèle Crimson Reach
export function ExperienceBillet() {
  const racineRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const { demo, actions } = useDemonstration();

  return (
    <div ref={racineRef} className={commun.racine}>
      <Menu racine={racineRef} hero={heroRef} />
      <main>
        <Hero hero={heroRef} />
        <Manifeste />
        <Parcours />
        <Notions />
        <Demo demo={demo} actions={actions} />
        <Verdict demo={demo} />
        <Questions />
        <Chiffres />
      </main>
      <Fin />
    </div>
  );
}
