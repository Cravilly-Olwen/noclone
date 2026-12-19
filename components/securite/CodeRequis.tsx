"use client";

// Écran du code Noclone, affiché avant l'espace client quand le client a activé ses codes (T17).
//
// Pourquoi à chaque chargement ?
// Sous la menace, le client doit pouvoir taper son code de détresse même si la session
// est déjà ouverte. Le layout reste monté pendant la navigation interne, le code n'est
// donc demandé qu'une fois par chargement de l'espace client.
//
// Le code habituel et le code de détresse donnent exactement la même réponse.
// C'est le serveur qui sert ensuite le vrai compte ou le faux, selon le code tapé.

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { BandeauDemo } from "@/components/demo/BandeauDemo";
import contenu from "@/components/layout/Contenu.module.css";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { creerClient } from "@/lib/supabase/client";

type Etat = "chargement" | "code" | "ouvert" | "erreur";

export function CodeRequis({ children }: { children: ReactNode }) {
  const [etat, setEtat] = useState<Etat>("chargement");
  const [code, setCode] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const router = useRouter();

  // On attend la session, puis on demande au serveur si un code est activé
  useEffect(() => {
    const supabase = creerClient();
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!session) return;
      const { data, error } = await supabase.rpc("code_demande");
      if (error) return setEtat("erreur");
      setEtat(data ? "code" : "ouvert");
    });
  }, []);

  async function ouvrir(evenement: FormEvent<HTMLFormElement>) {
    evenement.preventDefault();
    setEnCours(true);
    setErreur("");
    const { data, error } = await creerClient().rpc("ouvrir_avec_code", {
      code,
    });
    setEnCours(false);
    setCode("");
    if (error) return setErreur(error.message);
    if (data) return setErreur(data);
    setEtat("ouvert");
  }

  async function deconnecter() {
    await creerClient().auth.signOut();
    router.replace("/connexion");
  }

  if (etat === "ouvert") return children;
  if (etat === "chargement") return null;

  return (
    <>
      <BandeauDemo />
      <div className={contenu.contenu}>
        <main>
          <h1>Votre code Noclone</h1>
          {etat === "erreur" ? (
            <>
              <p role="alert">
                Service indisponible. Réessayez dans un instant.
              </p>
              <Button variant="secondary" onClick={() => location.reload()}>
                Réessayer
              </Button>
            </>
          ) : (
            <>
              <p>Entrez votre code à 6 chiffres pour ouvrir votre espace.</p>
              <form onSubmit={ouvrir}>
                <Field
                  label="Code à 6 chiffres"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  pattern="[0-9]{6}"
                  minLength={6}
                  maxLength={6}
                  required
                  autoFocus
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  error={erreur || undefined}
                />
                <Button type="submit" disabled={enCours || code.length !== 6}>
                  Ouvrir
                </Button>
              </form>
              <Button variant="secondary" onClick={deconnecter}>
                Se déconnecter
              </Button>
            </>
          )}
        </main>
      </div>
    </>
  );
}
