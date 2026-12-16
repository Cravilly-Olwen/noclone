"use client";

import { useCallback, useEffect, useState } from "react";
import {
  lireDonneesComptes,
  lireProfilClient,
  type Activite,
  type Compte,
  type ProfilClient,
} from "@/lib/banque/comptes";

export function useEspaceBanque() {
  const [profil, setProfil] = useState<ProfilClient | null>();
  const [comptes, setComptes] = useState<Compte[]>([]);
  const [activites, setActivites] = useState<Activite[]>([]);
  const [chargementComptes, setChargementComptes] = useState(true);
  const [erreurProfil, setErreurProfil] = useState("");
  const [erreurChargementComptes, setErreurChargementComptes] = useState("");

  const actualiserComptes = useCallback(async (clientId: string) => {
    const donnees = await lireDonneesComptes(clientId);
    setComptes(donnees.comptes);
    setActivites(donnees.activites);
    setErreurChargementComptes("");
  }, []);

  useEffect(() => {
    let actif = true;

    async function charger() {
      try {
        const client = await lireProfilClient();
        if (!actif) return;
        setProfil(client);
        if (!client) {
          setComptes([]);
          setActivites([]);
          return;
        }

        try {
          const donnees = await lireDonneesComptes(client.id);
          if (actif) {
            setComptes(donnees.comptes);
            setActivites(donnees.activites);
            setErreurChargementComptes("");
          }
        } catch (erreur) {
          if (actif) {
            setErreurChargementComptes(
              erreur instanceof Error
                ? erreur.message
                : "Impossible de charger vos comptes.",
            );
          }
        }
      } catch (erreur) {
        if (actif) {
          setErreurProfil(
            erreur instanceof Error
              ? erreur.message
              : "Impossible de charger votre profil.",
          );
        }
      } finally {
        if (actif) setChargementComptes(false);
      }
    }

    void charger();
    return () => {
      actif = false;
    };
  }, [actualiserComptes]);

  return {
    profil,
    comptes,
    activites,
    chargementComptes,
    erreurProfil,
    erreurChargementComptes,
    setComptes,
    setActivites,
    setErreurChargementComptes,
    actualiserComptes,
  };
}
