"use client";

import { useRef } from "react";
import commun from "./commun.module.css";
import { Hero } from "./Hero";
import { Manifeste } from "./Manifeste";
import { Menu } from "./Menu";
import { Parcours } from "./Parcours";

// On assemble ici la page du billet quantique dans le style du modèle Crimson Reach
export function ExperienceBillet() {
  const racineRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);

  return (
    <div ref={racineRef} className={commun.racine}>
      <Menu racine={racineRef} hero={heroRef} />
      <main>
        <Hero hero={heroRef} />
        <Manifeste />
        <Parcours />
      </main>
      <footer className={commun.pied}>
        <p>
          <strong>Noclone est une banque fictive.</strong> Aucune vraie donnée
          bancaire n’est demandée.
        </p>
        <p>Projet étudiant du cours 8WEB101, UQAC.</p>
      </footer>
    </div>
  );
}
