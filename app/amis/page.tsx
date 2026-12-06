"use client";

// Page des amis checkés (T15).
// Les demandes d'argent signées seront ajoutées ici à l'étape suivante.
// « use client », car la page utilise le navigateur et des états React.

import Link from "next/link";
import { useEffect, useState } from "react";
import { creerClient } from "@/lib/supabase/client";

type Ami = { id: string; prenom: string; nom: string; dateCheck: string };

// Amis checkés du client connecté, ou null sans session.
// Le RLS ne renvoie que ses propres amis et leur fiche.
async function lireAmis(): Promise<Ami[] | null> {
  const supabase = creerClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const { data: amis, error } = await supabase
    .from("amis")
    .select("ami_id, date_check")
    .order("date_check", { ascending: false });
  if (error) throw new Error(error.message);
  if (amis.length === 0) return [];

  // Prénom et nom des amis, lisibles grâce au RLS une fois le Check fait.
  const { data: fiches, error: erreurFiches } = await supabase
    .from("clients")
    .select("id, prenom, nom")
    .in(
      "id",
      amis.map((ami) => ami.ami_id),
    );
  if (erreurFiches) throw new Error(erreurFiches.message);

  return amis.map((ami) => {
    const fiche = fiches.find((f) => f.id === ami.ami_id);
    return {
      id: ami.ami_id,
      prenom: fiche?.prenom ?? "",
      nom: fiche?.nom ?? "",
      dateCheck: ami.date_check,
    };
  });
}

export default function PageAmis() {
  // undefined pendant le chargement, null sans session.
  const [amis, setAmis] = useState<Ami[] | null>();
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    lireAmis()
      .then(setAmis)
      .catch((e: Error) => setErreur(e.message));
  }, []);

  if (amis === undefined && !erreur) return null;

  if (amis === null) {
    return (
      <main>
        <h1>Mes amis</h1>
        <p>
          Connectez-vous pour voir vos amis.{" "}
          <Link href="/connexion">Se connecter</Link>
        </p>
      </main>
    );
  }

  return (
    <main>
      <h1>Mes amis</h1>
      <p>
        Seuls vos amis checkés en personne peuvent vous envoyer des demandes
        d’argent signées.
      </p>

      {erreur && <p role="alert">{erreur}</p>}

      {amis && amis.length === 0 && <p>Vous n’avez encore aucun ami checké.</p>}

      {amis && amis.length > 0 && (
        <ul>
          {amis.map((ami) => (
            <li key={ami.id}>
              <strong>
                {ami.prenom} {ami.nom}
              </strong>
              , checké le{" "}
              {new Date(ami.dateCheck).toLocaleDateString("fr-CA", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
            </li>
          ))}
        </ul>
      )}

      <p>
        <Link href="/amis/check">Faire un Check avec un ami</Link>
      </p>
    </main>
  );
}
