// Fonction Edge "passkeys", le serveur de Noclone pour les passkeys.
//
// Pourquoi une fonction Edge ?
// Les pages du site s'exécutent dans le navigateur du visiteur, qui peut lire, modifier
// ou contourner leur JavaScript. Vérifier une passkey ou utiliser la clé secrète de Supabase
// doit donc se faire ailleurs, dans un endroit que le visiteur ne contrôle pas.
// Cette fonction s'exécute sur les serveurs de Supabase et joue ce rôle de serveur.
//
// Déroulement commun à toutes les actions
//   1. xxx-options    le site demande un défi. La fonction le crée, l'enregistre dans la table
//                     defis (180 secondes, usage unique) et renvoie les options pour l'appareil.
//   2. L'appareil crée une passkey ou signe le défi, après l'empreinte, le visage ou le NIP.
//   3. xxx-verifier   la fonction consomme le défi, vérifie la réponse avec SimpleWebAuthn
//                     (défi, origine du site, domaine, vérification de l'utilisateur), puis agit.
//
// Actions disponibles
//   inscription      crée le compte, sa fiche client et sa première passkey, puis ouvre la session
//   connexion        vérifie la signature d'une passkey existante et ouvre la session
//   confirmation     confirme une opération sensible d'un client connecté (T15)
//   ajout            ajoute une passkey sur un autre appareil, après une confirmation (T31)
//   recuperation     remplace les passkeys perdues grâce au code de récupération (T15)
//
// Secrets
//   SITES_AUTORISES  adresses des sites autorisés, séparées par des virgules
//                    (Supabase > Edge Functions > Secrets)
//   La clé secrète et l'adresse du projet sont fournies automatiquement par Supabase.
//   La clé secrète contourne le RLS, c'est pourquoi elle ne doit jamais apparaître dans le site.

import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from 'npm:@simplewebauthn/server@14.0.3';
import { isoBase64URL } from 'npm:@simplewebauthn/server@14.0.3/helpers';

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

const sitesAutorises = (Deno.env.get('SITES_AUTORISES') ?? '')
  .split(',')
  .map((site) => site.trim());

// Durées de validité, en secondes. Le site doit réaliser une opération confirmée en 2 minutes.
const DUREE_DEFI = 180;
const DUREE_CONFIRMATION = 120;

const FORMAT_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Colonnes d'une passkey nécessaires pour vérifier sa signature.
const COLONNES_PASSKEY = 'id, client_id, identifiant_webauthn, identifiant_passkey, cle_publique, compteur_signatures, transports';

// Client Supabase côté serveur, avec la clé secrète et donc tous les droits.
const cleSecrete = Deno.env.get('SUPABASE_SECRET_KEYS')
  ? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')).default
  : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

const supabase = createClient(Deno.env.get('SUPABASE_URL'), cleSecrete, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// ---------------------------------------------------------------------------
// Réception des requêtes
// Seuls les sites autorisés sont acceptés. Les en-têtes CORS permettent au navigateur
// de transmettre la réponse, car le site et la fonction sont sur deux domaines différents.
// Une erreur prévue renvoie son message au site, une erreur imprévue reste dans les journaux.
// ---------------------------------------------------------------------------

const actions = {
  'inscription-options': inscriptionOptions,
  'inscription-verifier': inscriptionVerifier,
  'connexion-options': connexionOptions,
  'connexion-verifier': connexionVerifier,
  'confirmation-options': confirmationOptions,
  'confirmation-verifier': confirmationVerifier,
  'ajout-options': ajoutOptions,
  'ajout-verifier': ajoutVerifier,
  'recuperation-options': recuperationOptions,
  'recuperation-verifier': recuperationVerifier,
};

// Erreur dont le message peut être montré au client.
class ErreurUtilisateur extends Error {}

Deno.serve(async (requete) => {
  const site = requete.headers.get('Origin');
  if (!sitesAutorises.includes(site)) {
    return new Response('Site non autorisé', { status: 403 });
  }

  const entetes = {
    'Access-Control-Allow-Origin': site,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
  if (requete.method === 'OPTIONS') {
    return new Response(null, { headers: entetes });
  }

  const repondre = (statut, donnees) =>
    new Response(JSON.stringify(donnees), {
      status: statut,
      headers: { ...entetes, 'Content-Type': 'application/json' },
    });

  const corps = await requete.json().catch(() => ({}));
  const action = actions[corps.action];
  if (!action) {
    return repondre(400, { erreur: 'Action inconnue.' });
  }

  // Domaine auquel les passkeys sont liées, par exemple localhost.
  const domaine = new URL(site).hostname;

  try {
    return repondre(200, await action(corps, site, domaine, requete));
  } catch (erreur) {
    if (erreur instanceof ErreurUtilisateur) {
      return repondre(400, { erreur: erreur.message });
    }
    console.error(erreur);
    return repondre(500, { erreur: 'Service indisponible. Réessayez dans un instant.' });
  }
});

// ---------------------------------------------------------------------------
// Inscription
// Le formulaire est vérifié ici aussi, car les contrôles du navigateur peuvent être contournés.
// Il est gardé avec le défi, et le compte n'est créé qu'une fois la passkey vérifiée.
// ---------------------------------------------------------------------------

async function inscriptionOptions(corps, site, domaine) {
  const prenom = String(corps.prenom ?? '').trim();
  const nom = String(corps.nom ?? '').trim();
  const courriel = String(corps.courriel ?? '').trim().toLowerCase();

  if (prenom.length < 1 || prenom.length > 50 || nom.length < 1 || nom.length > 50) {
    throw new ErreurUtilisateur('Indiquez un prénom et un nom de 50 caractères au plus.');
  }
  if (courriel.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) {
    throw new ErreurUtilisateur('Courriel invalide.');
  }

  // Un courriel déjà utilisé est refusé avant que l'appareil crée une passkey inutile.
  const { data: existe, error } = await supabase.rpc('courriel_existe', { courriel });
  if (error) throw error;
  if (existe) {
    throw new ErreurUtilisateur('Un compte existe déjà avec ce courriel. Connectez-vous.');
  }

  const options = await optionsCreation(domaine, courriel, `${prenom} ${nom}`);
  const defiId = await memoriserDefi('inscription', options.challenge, domaine, {
    prenom,
    nom,
    courriel,
    identifiant_webauthn: options.user.id,
  });
  return { defiId, options };
}

async function inscriptionVerifier(corps, site, domaine) {
  const defi = await consommerDefi(corps.defiId, 'inscription', domaine);
  const { prenom, nom, courriel } = defi.donnees;
  const passkey = await verifierCreation(corps.reponse, defi, site, domaine);

  // Compte Supabase Auth sans mot de passe.
  const { data: compte, error: erreurCompte } = await supabase.auth.admin.createUser({
    email: courriel,
    email_confirm: true,
  });
  if (erreurCompte?.code === 'email_exists') {
    throw new ErreurUtilisateur('Un compte existe déjà avec ce courriel. Connectez-vous.');
  }
  if (erreurCompte) throw erreurCompte;
  const clientId = compte.user.id;

  // Fiche client, qui crée aussi les comptes de démonstration (T03), puis passkey.
  // Si l'une échoue, le compte est supprimé pour ne rien laisser à moitié.
  try {
    const { error } = await supabase.from('clients').insert({ id: clientId, prenom, nom });
    if (error) throw error;
    await enregistrerPasskey(clientId, defi, passkey);
  } catch (erreur) {
    await supabase.auth.admin.deleteUser(clientId);
    throw erreur;
  }

  return { tokenHash: await jetonDeSession(clientId) };
}

// ---------------------------------------------------------------------------
// Connexion
// Aucune liste de passkeys n'est envoyée. Le navigateur propose celles qu'il connaît pour ce site,
// personne n'a donc à saisir de courriel, et on ne révèle pas qui possède un compte.
// ---------------------------------------------------------------------------

async function connexionOptions(corps, site, domaine) {
  const options = await generateAuthenticationOptions({
    rpID: domaine,
    userVerification: 'required',
    timeout: DUREE_DEFI * 1000,
  });
  const defiId = await memoriserDefi('connexion', options.challenge, domaine);
  return { defiId, options };
}

async function connexionVerifier(corps, site, domaine) {
  const reponse = verifierFormatReponse(corps.reponse);
  const defi = await consommerDefi(corps.defiId, 'connexion', domaine);

  const { data: passkey, error } = await supabase
    .from('passkeys')
    .select(COLONNES_PASSKEY)
    .eq('identifiant_passkey', reponse.id)
    .maybeSingle();
  if (error) throw error;
  if (!passkey) {
    throw new ErreurUtilisateur('Passkey inconnue. Choisissez-en une autre ou ouvrez un compte.');
  }

  await verifierSignature(reponse, defi, site, domaine, passkey);
  return { tokenHash: await jetonDeSession(passkey.client_id) };
}

// ---------------------------------------------------------------------------
// Confirmation d'une opération sensible (T15)
// Seules les passkeys du client connecté peuvent signer. Le défi contient 16 octets aléatoires
// suivis de l'empreinte SHA-256 de l'opération et de ses détails (montant, motif).
// La signature couvre donc aussi le contenu. La fonction SQL qui réalise l'opération
// utilise ensuite la confirmation avec utiliser_confirmation() ou utiliser_confirmation_signee().
// ---------------------------------------------------------------------------

async function confirmationOptions(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);

  const operation = String(corps.operation ?? '');
  if (!/^[a-z-]{1,50}$/.test(operation)) {
    throw new ErreurUtilisateur('Opération inconnue.');
  }
  const details = corps.details ?? {};
  if (typeof details !== 'object' || Array.isArray(details) || JSON.stringify(details).length > 1000) {
    throw new ErreurUtilisateur('Détails de l\'opération invalides.');
  }

  const passkeys = await passkeysDuClient(clientId);
  if (passkeys.length === 0) {
    throw new ErreurUtilisateur('Aucune passkey sur ce compte.');
  }

  const empreinte = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify({ operation, details })),
  );
  const defi = new Uint8Array(48);
  defi.set(crypto.getRandomValues(new Uint8Array(16)));
  defi.set(new Uint8Array(empreinte), 16);

  const options = await generateAuthenticationOptions({
    rpID: domaine,
    challenge: defi,
    userVerification: 'required',
    timeout: DUREE_DEFI * 1000,
    allowCredentials: passkeys.map(({ identifiant_passkey, transports }) => ({ id: identifiant_passkey, transports })),
  });

  const defiId = await memoriserDefi('confirmation', options.challenge, domaine, {
    client_id: clientId,
    operation,
    details,
  });
  return { defiId, options };
}

async function confirmationVerifier(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);
  const reponse = verifierFormatReponse(corps.reponse);
  const defi = await consommerDefi(corps.defiId, 'confirmation', domaine, clientId);

  const { data: passkey, error } = await supabase
    .from('passkeys')
    .select(COLONNES_PASSKEY)
    .eq('identifiant_passkey', reponse.id)
    .eq('client_id', clientId)
    .maybeSingle();
  if (error) throw error;
  if (!passkey) {
    throw new ErreurUtilisateur('Cette passkey n\'appartient pas à votre compte.');
  }

  await verifierSignature(reponse, defi, site, domaine, passkey);

  // Confirmation à usage unique. Les confirmations expirées sont supprimées au passage.
  await supabase.from('confirmations').delete().lt('date_expiration', new Date().toISOString());
  const { data: confirmation, error: erreurConfirmation } = await supabase
    .from('confirmations')
    .insert({
      client_id: clientId,
      operation: defi.donnees.operation,
      details: defi.donnees.details ?? {},
      date_expiration: new Date(Date.now() + DUREE_CONFIRMATION * 1000).toISOString(),
    })
    .select('id')
    .single();
  if (erreurConfirmation) throw erreurConfirmation;

  return { confirmationId: confirmation.id };
}

// ---------------------------------------------------------------------------
// Ajout d'une passkey sur un autre appareil (T31)
// Le client doit être connecté et avoir confirmé avec une de ses passkeys (opération ajouter-passkey).
// Un pirate qui aurait volé la session ne peut donc pas ajouter sa propre passkey au compte.
// La confirmation est supprimée dans la même requête qui la vérifie, elle ne sert qu'une fois.
// ---------------------------------------------------------------------------

async function ajoutOptions(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);

  const confirmationId = String(corps.confirmationId ?? '');
  if (!FORMAT_UUID.test(confirmationId)) {
    throw new ErreurUtilisateur('Confirmez d\'abord avec une de vos passkeys.');
  }
  const { data: confirmation, error } = await supabase
    .from('confirmations')
    .delete()
    .eq('id', confirmationId)
    .eq('client_id', clientId)
    .eq('operation', 'ajouter-passkey')
    .gt('date_expiration', new Date().toISOString())
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!confirmation) {
    throw new ErreurUtilisateur('Confirmez d\'abord avec une de vos passkeys.');
  }

  return await preparerNouvellePasskey('ajout', clientId, domaine);
}

async function ajoutVerifier(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);
  const defi = await consommerDefi(corps.defiId, 'ajout', domaine, clientId);
  const passkey = await verifierCreation(corps.reponse, defi, site, domaine);
  await enregistrerPasskey(clientId, defi, passkey);
  return { ajoutee: true };
}

// ---------------------------------------------------------------------------
// Récupération du compte avec le code de récupération (T15)
// Le client a perdu toutes ses passkeys. Il donne son courriel et son code, noté sur papier.
// Le message d'erreur est le même dans tous les cas, pour ne pas révéler qui a un compte.
// Le code n'est utilisé qu'à la deuxième étape, une fois la nouvelle passkey vérifiée,
// pour qu'une opération annulée ne le fasse pas perdre.
// ---------------------------------------------------------------------------

async function recuperationOptions(corps, site, domaine) {
  const courriel = String(corps.courriel ?? '').trim().toLowerCase();
  const empreinte = await empreinteCode(corps.code);
  const incorrect = 'Courriel ou code de récupération incorrect.';
  if (!empreinte || courriel.length > 254) throw new ErreurUtilisateur(incorrect);

  const { data: clientId, error } = await supabase.rpc('verifier_code_recuperation', {
    courriel,
    empreinte_code: empreinte,
  });
  if (error) throw error;
  if (!clientId) throw new ErreurUtilisateur(incorrect);

  return await preparerNouvellePasskey('recuperation', clientId, domaine, { empreinte });
}

async function recuperationVerifier(corps, site, domaine) {
  const defi = await consommerDefi(corps.defiId, 'recuperation', domaine);
  const clientId = defi.donnees.client_id;
  const passkey = await verifierCreation(corps.reponse, defi, site, domaine);

  const { data: utilise, error } = await supabase.rpc('utiliser_code_recuperation', {
    client: clientId,
    empreinte_code: defi.donnees.empreinte,
  });
  if (error) throw error;
  if (!utilise) {
    throw new ErreurUtilisateur('Ce code de récupération a déjà servi.');
  }

  await enregistrerPasskey(clientId, defi, passkey);
  return { tokenHash: await jetonDeSession(clientId) };
}

// ---------------------------------------------------------------------------
// Outils pour créer une passkey (inscription, ajout et récupération)
// ---------------------------------------------------------------------------

// Options de création d'une passkey. Le nom Noclone et le domaine sont affichés par l'appareil.
// La passkey est enregistrée dans l'appareil (connexion sans courriel), l'empreinte, le visage
// ou le NIP est obligatoire, et le modèle de l'appareil n'est pas demandé (attestation none).
function optionsCreation(domaine, courriel, nomAffiche, autres = {}) {
  return generateRegistrationOptions({
    rpName: 'Noclone',
    rpID: domaine,
    userName: courriel,
    userDisplayName: nomAffiche,
    attestationType: 'none',
    timeout: DUREE_DEFI * 1000,
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    ...autres,
  });
}

// Prépare une passkey supplémentaire pour un client existant, et enregistre le défi.
// Elle garde le même identifiant de compte que les autres passkeys, et l'appareil refuse
// d'en créer une deuxième là où il en a déjà une (excludeCredentials).
async function preparerNouvellePasskey(type, clientId, domaine, donnees = {}) {
  const passkeys = await passkeysDuClient(clientId);
  const { data: client, error } = await supabase.from('clients').select('prenom, nom').eq('id', clientId).single();
  if (error) throw error;

  const options = await optionsCreation(domaine, await courrielDuClient(clientId), `${client.prenom} ${client.nom}`, {
    userID: passkeys.length > 0 ? isoBase64URL.toBuffer(passkeys[0].identifiant_webauthn) : undefined,
    excludeCredentials: passkeys.map(({ identifiant_passkey, transports }) => ({ id: identifiant_passkey, transports })),
  });

  const defiId = await memoriserDefi(type, options.challenge, domaine, {
    ...donnees,
    client_id: clientId,
    identifiant_webauthn: options.user.id,
  });
  return { defiId, options };
}

// Vérifie la passkey créée par l'appareil et la renvoie.
async function verifierCreation(reponse, defi, site, domaine) {
  try {
    const verification = await verifyRegistrationResponse({
      response: reponse,
      expectedChallenge: defi.valeur,
      expectedOrigin: site,
      expectedRPID: domaine,
      requireUserVerification: true,
    });
    if (verification.verified) return verification.registrationInfo.credential;
  } catch (erreur) {
    console.warn('Passkey refusée', erreur);
  }
  throw new ErreurUtilisateur('Passkey refusée. Réessayez.');
}

// Enregistre une passkey vérifiée pour ce client.
async function enregistrerPasskey(clientId, defi, passkey) {
  const { error } = await supabase.from('passkeys').insert({
    client_id: clientId,
    identifiant_webauthn: defi.donnees.identifiant_webauthn,
    identifiant_passkey: passkey.id,
    cle_publique: isoBase64URL.fromBuffer(passkey.publicKey),
    compteur_signatures: passkey.counter,
    transports: passkey.transports ?? [],
  });
  if (error?.code === '23505') {
    throw new ErreurUtilisateur('Cette passkey est déjà enregistrée.');
  }
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Outils pour vérifier une signature (connexion et confirmation)
// ---------------------------------------------------------------------------

function verifierFormatReponse(reponse) {
  if (typeof reponse?.id !== 'string' || typeof reponse?.response !== 'object') {
    throw new ErreurUtilisateur('Réponse de l\'appareil incomplète.');
  }
  return reponse;
}

// Vérifie la signature avec la clé publique de la passkey, puis met à jour son compteur
// (anti-clonage) et sa date de dernière utilisation. L'identifiant de compte renvoyé
// par l'appareil (userHandle) doit aussi correspondre à celui de la passkey.
async function verifierSignature(reponse, defi, site, domaine, passkey) {
  const userHandle = reponse.response.userHandle;
  let verification = null;
  if (!userHandle || userHandle === passkey.identifiant_webauthn) {
    try {
      verification = await verifyAuthenticationResponse({
        response: reponse,
        expectedChallenge: defi.valeur,
        expectedOrigin: site,
        expectedRPID: domaine,
        requireUserVerification: true,
        credential: {
          id: passkey.identifiant_passkey,
          publicKey: isoBase64URL.toBuffer(passkey.cle_publique),
          counter: passkey.compteur_signatures,
          transports: passkey.transports,
        },
      });
    } catch (erreur) {
      console.warn('Signature refusée', erreur);
    }
  }
  if (!verification?.verified) {
    throw new ErreurUtilisateur('Signature refusée. Réessayez.');
  }

  await supabase
    .from('passkeys')
    .update({
      compteur_signatures: verification.authenticationInfo.newCounter,
      date_derniere_utilisation: new Date().toISOString(),
    })
    .eq('id', passkey.id);
}

// ---------------------------------------------------------------------------
// Outils communs
// ---------------------------------------------------------------------------

// Identifiant du client connecté, retrouvé grâce au jeton de session envoyé par le site.
// Supabase Auth vérifie que le jeton est authentique et n'a pas expiré.
async function clientConnecte(requete) {
  const jeton = (requete.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data, error } = await supabase.auth.getUser(jeton);
  if (error || !data.user) {
    throw new ErreurUtilisateur('Session expirée. Reconnectez-vous.');
  }
  return data.user.id;
}

async function passkeysDuClient(clientId) {
  const { data, error } = await supabase
    .from('passkeys')
    .select('identifiant_webauthn, identifiant_passkey, transports')
    .eq('client_id', clientId);
  if (error) throw error;
  return data;
}

async function courrielDuClient(clientId) {
  const { data, error } = await supabase.auth.admin.getUserById(clientId);
  if (error) throw error;
  return data.user.email ?? '';
}

// Supabase Auth ne sait pas qu'on vient de vérifier une passkey. On lui demande donc,
// avec la clé secrète, un jeton de connexion à usage unique (celui d'un lien magique,
// mais aucun courriel n'est envoyé). Le navigateur l'échange contre une session avec verifyOtp().
async function jetonDeSession(clientId) {
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email: await courrielDuClient(clientId),
  });
  if (error) throw error;
  return data.properties.hashed_token;
}

// Empreinte SHA-256 d'un code de récupération, sans tirets ni espaces et en majuscules.
// Renvoie null si le code n'a pas le bon format (24 caractères hexadécimaux).
async function empreinteCode(code) {
  const propre = String(code ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (!/^[0-9A-F]{24}$/.test(propre)) return null;
  const empreinte = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(propre));
  return [...new Uint8Array(empreinte)].map((octet) => octet.toString(16).padStart(2, '0')).join('');
}

// Défis
// memoriserDefi enregistre un défi et supprime au passage ceux qui ont expiré.
// consommerDefi le lit et le supprime dans la même requête, il ne sert donc qu'une fois.
// Avec clientId, le défi doit aussi avoir été créé pour ce même client.

async function memoriserDefi(type, valeur, domaine, donnees = {}) {
  await supabase.from('defis').delete().lt('date_expiration', new Date().toISOString());
  const { data, error } = await supabase
    .from('defis')
    .insert({
      type,
      valeur,
      domaine,
      donnees,
      date_expiration: new Date(Date.now() + DUREE_DEFI * 1000).toISOString(),
    })
    .select('id')
    .single();
  if (error) throw error;
  return data.id;
}

async function consommerDefi(defiId, type, domaine, clientId = null) {
  const expire = new ErreurUtilisateur('Délai dépassé. Réessayez.');
  if (typeof defiId !== 'string' || !FORMAT_UUID.test(defiId)) throw expire;

  const { data: defi, error } = await supabase
    .from('defis')
    .delete()
    .eq('id', defiId)
    .eq('type', type)
    .eq('domaine', domaine)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!defi || new Date(defi.date_expiration) < new Date()) throw expire;
  if (clientId && defi.donnees.client_id !== clientId) throw expire;
  return defi;
}
