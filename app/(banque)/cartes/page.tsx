"use client";

// Page des cartes bancaires.
//
// Pourquoi bloquer sans passkey, mais débloquer avec ?
// Une carte perdue ou volée doit pouvoir être bloquée tout de suite, en un clic.
// La débloquer demande une passkey : un voleur qui a pris le téléphone déverrouillé
// ne peut pas réactiver la carte.
//
// Fonctions SQL utilisées
//   bloquer_carte         immédiate
//   debloquer_carte       après une confirmation par passkey (opération "debloquer-carte")
//   ajouter_carte         après une confirmation par passkey (opération "ajouter-carte")
//   personnaliser_carte   compte débité, couleur et surnom
//   supprimer_carte       définitive, après une confirmation dans une modale
//
// "use client", car la page utilise le navigateur et des états React.

import { type SubmitEvent, useEffect, useRef, useState } from "react";
import { CarteBancaire } from "@/components/banque/CarteBancaire";
import { ConfirmationPasskey } from "@/components/securite/ConfirmationPasskey";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { creerClient } from "@/lib/supabase/client";
import styles from "./page.module.css";

type Couleur = "cobalt" | "emerald" | "cherry" | "lavender";
type Compte = { id: string; nom: string };
type Carte = {
  id: string;
  numero: string;
  cvv: string;
  surnom: string | null;
  couleur: Couleur;
  bloquee: boolean;
  date_expiration: string;
  compte_id: string;
  comptes: { nom: string };
};

const couleurs: { valeur: Couleur; texte: string }[] = [
  { valeur: "cobalt", texte: "Cobalt" },
  { valeur: "emerald", texte: "Émeraude" },
  { valeur: "cherry", texte: "Cerise" },
  { valeur: "lavender", texte: "Lavande" },
];

// Cartes et comptes du client connecté. Le RLS ne renvoie que les siens.
async function lireDonnees(): Promise<{ cartes: Carte[]; comptes: Compte[] }> {
  const supabase = creerClient();
  const [cartes, comptes] = await Promise.all([
    supabase
      .from("cartes")
      .select(
        "id, numero, cvv, surnom, couleur, bloquee, date_expiration, compte_id, comptes(nom)",
      )
      .order("date_expiration")
      .throwOnError(),
    supabase
      .from("comptes")
      .select("id, nom")
      // Un coffre ne porte pas de carte
      .neq("type", "coffre")
      .order("date_creation")
      .throwOnError(),
  ]);
  return { cartes: cartes.data as unknown as Carte[], comptes: comptes.data };
}

// Champs communs à l'ajout et à la personnalisation : compte débité, couleur, surnom.
// Non contrôlés, lus avec FormData à l'envoi.
function ChampsCarte({
  id,
  comptes,
  carte,
}: {
  id: string;
  comptes: Compte[];
  carte?: Carte;
}) {
  return (
    <>
      <label htmlFor={`${id}-compte`}>Compte débité</label>
      <select id={`${id}-compte`} name="compte" defaultValue={carte?.compte_id}>
        {comptes.map((compte) => (
          <option key={compte.id} value={compte.id}>
            {compte.nom}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-couleur`}>Couleur</label>
      <select
        id={`${id}-couleur`}
        name="couleur"
        defaultValue={carte?.couleur ?? "cobalt"}
      >
        {couleurs.map((couleur) => (
          <option key={couleur.valeur} value={couleur.valeur}>
            {couleur.texte}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-surnom`}>Surnom (facultatif)</label>
      <input
        id={`${id}-surnom`}
        name="surnom"
        maxLength={30}
        defaultValue={carte?.surnom ?? ""}
        placeholder="Courses, voyages..."
      />
    </>
  );
}

// Valeurs d'un formulaire ChampsCarte, aux noms des paramètres SQL.
function lireChamps(formulaire: HTMLFormElement) {
  const champs = new FormData(formulaire);
  return {
    compte: String(champs.get("compte")),
    couleur_carte: String(champs.get("couleur")),
    surnom_carte: String(champs.get("surnom")),
  };
}

export default function PageCartes() {
  // undefined pendant le chargement.
  const [donnees, setDonnees] = useState<{
    cartes: Carte[];
    comptes: Compte[];
  }>();
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  // Cartes dont le numéro complet est affiché.
  const [visibles, setVisibles] = useState<string[]>([]);
  const formulaireAjout = useRef<HTMLFormElement>(null);
  // Carte en cours de personnalisation, affichée dans la modale.
  const [carteEditee, setCarteEditee] = useState<Carte | null>(null);
  // Carte dont la suppression attend une confirmation.
  const [carteASupprimer, setCarteASupprimer] = useState<Carte | null>(null);

  function recharger() {
    lireDonnees()
      .then(setDonnees)
      .catch((e: Error) => setErreur(e.message));
  }

  useEffect(recharger, []);

  async function bloquer(id: string) {
    setErreur("");
    const { error } = await creerClient().rpc("bloquer_carte", {
      id_carte: id,
    });
    if (error) return setErreur(error.message);
    setMessage("Carte bloquée. Plus aucun paiement ne passera avec elle.");
    recharger();
  }

  // Appelées par ConfirmationPasskey une fois la passkey vérifiée.
  // Une erreur lancée ici s'affiche sous le bouton.
  async function debloquer(id: string, confirmationId: string) {
    const { error } = await creerClient().rpc("debloquer_carte", {
      id_carte: id,
      id_confirmation: confirmationId,
    });
    if (error) throw new Error(error.message);
    setMessage("Carte débloquée.");
    recharger();
  }

  async function ajouter(confirmationId: string) {
    const { error } = await creerClient().rpc("ajouter_carte", {
      id_confirmation: confirmationId,
      ...lireChamps(formulaireAjout.current!),
    });
    if (error) throw new Error(error.message);
    formulaireAjout.current!.reset();
    setMessage("Nouvelle carte ajoutée.");
    recharger();
  }

  async function personnaliser(id: string, e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setErreur("");
    const { error } = await creerClient().rpc("personnaliser_carte", {
      id_carte: id,
      ...lireChamps(e.currentTarget),
    });
    if (error) return setErreur(error.message);
    setCarteEditee(null);
    setMessage("Carte modifiée.");
    recharger();
  }

  async function supprimer(id: string) {
    setErreur("");
    const { error } = await creerClient().rpc("supprimer_carte", {
      id_carte: id,
    });
    if (error) return setErreur(error.message);
    setCarteASupprimer(null);
    setMessage("Carte supprimée.");
    recharger();
  }

  if (donnees === undefined && !erreur) return null;
  const cartes = donnees?.cartes ?? [];
  const comptes = donnees?.comptes ?? [];

  return (
    <main>
      <h1>Mes cartes</h1>
      <p>
        Carte perdue ou volée ? Bloquez-la en un clic. Pour la débloquer, votre
        passkey vous sera demandée.
      </p>

      {erreur && <p role="alert">{erreur}</p>}
      <p role="status">{message}</p>

      {cartes.length === 0 && <p>Vous n&apos;avez pas encore de carte.</p>}

      <div className={styles.grille}>
        {cartes.map((carte) => {
          const visible = visibles.includes(carte.id);
          return (
            <div key={carte.id} className={styles.carte}>
              <CarteBancaire
                nom={carte.surnom ?? carte.comptes.nom}
                numero={carte.numero}
                cvv={carte.cvv}
                numeroVisible={visible}
                couleur={carte.couleur}
                dateExpiration={carte.date_expiration}
                bloquee={carte.bloquee}
              />
              <p className={styles.compte}>Débite : {carte.comptes.nom}</p>
              <div className={styles.actions}>
                {carte.bloquee ? (
                  <ConfirmationPasskey
                    operation="debloquer-carte"
                    variant="secondary"
                    onConfirmation={(confirmationId) =>
                      debloquer(carte.id, confirmationId)
                    }
                  >
                    Débloquer
                  </ConfirmationPasskey>
                ) : (
                  <Button variant="danger" onClick={() => bloquer(carte.id)}>
                    Bloquer
                  </Button>
                )}
                <details
                  className={styles.menu}
                  onClick={(e) => {
                    if ((e.target as HTMLElement).closest("menu button"))
                      e.currentTarget.open = false;
                  }}
                >
                  <summary>Options</summary>
                  <menu>
                    <li>
                      <button
                        type="button"
                        className={styles.item}
                        onClick={() =>
                          setVisibles((v) =>
                            visible
                              ? v.filter((id) => id !== carte.id)
                              : [...v, carte.id],
                          )
                        }
                      >
                        {visible
                          ? "Masquer le numéro et le CVV"
                          : "Afficher le numéro et le CVV"}
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        className={styles.item}
                        onClick={() => {
                          setErreur("");
                          setCarteEditee(carte);
                        }}
                      >
                        Personnaliser
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        className={`${styles.item} ${styles.danger}`}
                        onClick={() => {
                          setErreur("");
                          setCarteASupprimer(carte);
                        }}
                      >
                        Supprimer
                      </button>
                    </li>
                  </menu>
                </details>
              </div>
            </div>
          );
        })}
      </div>

      <Modal
        open={carteEditee !== null}
        onClose={() => setCarteEditee(null)}
        title="Personnaliser la carte"
      >
        {carteEditee && (
          // key : les champs non contrôlés repartent des valeurs de la carte ouverte.
          <form
            key={carteEditee.id}
            onSubmit={(e) => personnaliser(carteEditee.id, e)}
          >
            <ChampsCarte
              id={carteEditee.id}
              comptes={comptes}
              carte={carteEditee}
            />
            {erreur && <p role="alert">{erreur}</p>}
            <button type="submit">Enregistrer</button>
          </form>
        )}
      </Modal>

      <Modal
        open={carteASupprimer !== null}
        onClose={() => setCarteASupprimer(null)}
        title="Supprimer la carte ?"
      >
        {carteASupprimer && (
          <>
            <p>
              La carte {carteASupprimer.surnom ?? carteASupprimer.comptes.nom}{" "}
              se terminant par {carteASupprimer.numero.slice(-4)} sera supprimée
              définitivement. Pour la remplacer, il faudra créer une nouvelle
              carte, avec un nouveau numéro.
            </p>
            {erreur && <p role="alert">{erreur}</p>}
            <Button
              variant="secondary"
              onClick={() => setCarteASupprimer(null)}
            >
              Annuler
            </Button>{" "}
            <Button
              variant="danger"
              onClick={() => supprimer(carteASupprimer.id)}
            >
              Supprimer la carte
            </Button>
          </>
        )}
      </Modal>

      <section>
        <h2>Ajouter une carte</h2>
        <p>
          Une nouvelle carte est un nouveau moyen de payer : votre passkey vous
          sera demandée.
        </p>
        <form ref={formulaireAjout} onSubmit={(e) => e.preventDefault()}>
          <ChampsCarte id="nouvelle" comptes={comptes} />
          <ConfirmationPasskey
            operation="ajouter-carte"
            disabled={comptes.length === 0}
            onConfirmation={ajouter}
          >
            Créer la carte
          </ConfirmationPasskey>
        </form>
      </section>
    </main>
  );
}
