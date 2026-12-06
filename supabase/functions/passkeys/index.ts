// Fonction Edge « passkeys », le serveur de Noclone pour les passkeys.
//
// Pourquoi une fonction Edge ?
// Les pages d'inscription et de connexion s'exécutent dans le navigateur du visiteur,
// qui peut lire, modifier ou contourner leur JavaScript. Vérifier une passkey ou utiliser la clé
// secrète de Supabase doit donc se faire ailleurs, dans un endroit que le visiteur ne contrôle pas.
// Cette fonction s'exécute sur les serveurs de Supabase et joue ce rôle de serveur.
//
// Actions disponibles
//   inscription-options    vérifie le formulaire et prépare la création de la passkey
//   inscription-verifier   vérifie la passkey créée, crée le compte et ouvre la session
//   connexion-options      prépare la connexion
//   connexion-verifier     vérifie la signature de la passkey et ouvre la session
//   confirmation-options   prépare la confirmation d'une opération sensible par un client connecté
//   confirmation-verifier  vérifie la signature et enregistre la confirmation
//   ajout-options          prépare l'ajout d'une passkey sur un autre appareil, après une confirmation
//   ajout-verifier         vérifie la nouvelle passkey et l'enregistre
//   recuperation-options   vérifie le courriel et le code de récupération, prépare une nouvelle passkey
//   recuperation-verifier  vérifie la nouvelle passkey, l'enregistre et ouvre la session

import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from 'npm:@simplewebauthn/server@14.0.3';
import { isoBase64URL } from 'npm:@simplewebauthn/server@14.0.3/helpers';

// Sites autorisés à appeler la fonction.
// Définis dans Supabase > Edge Functions > Secrets, séparés par des virgules.
const sitesAutorises = (Deno.env.get('SITES_AUTORISES') ?? '')
  .split(',')
  .map((site) => site.trim());

// Durée de validité d'un défi, en secondes.
const DUREE_DEFI = 180;

// Durée de validité d'une confirmation, en secondes.
// Le site doit réaliser l'opération confirmée dans ce délai.
const DUREE_CONFIRMATION = 120;

// Clé secrète du projet, fournie automatiquement par Supabase à la fonction.
// Elle contourne le RLS, c'est pourquoi elle ne doit jamais apparaître dans le site.
const cleSecrete = Deno.env.get('SUPABASE_SECRET_KEYS')
  ? JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')).default
  : Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

// Client Supabase côté serveur, avec tous les droits.
const supabase = createClient(Deno.env.get('SUPABASE_URL'), cleSecrete, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Les actions que le site peut demander.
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

Deno.serve(async (requete) => {
  // Adresse du site qui appelle la fonction, par exemple http://localhost:5500
  const site = requete.headers.get('Origin');

  // Un site absent de la liste est refusé immédiatement.
  if (!sitesAutorises.includes(site)) {
    return new Response('Site non autorisé', { status: 403 });
  }

  // En-têtes CORS, nécessaires car le site et la fonction sont sur deux domaines différents.
  // Le navigateur ne transmet la réponse que si la fonction autorise ce site.
  const entetes = {
    'Access-Control-Allow-Origin': site,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };

  // Avant le vrai appel, le navigateur demande la permission avec une requête OPTIONS.
  if (requete.method === 'OPTIONS') {
    return new Response(null, { headers: entetes });
  }

  // Envoie une réponse JSON au site.
  function repondre(statut, donnees) {
    return new Response(JSON.stringify(donnees), {
      status: statut,
      headers: { ...entetes, 'Content-Type': 'application/json' },
    });
  }

  // Lecture des données envoyées par le site.
  const corps = await requete.json().catch(() => ({}));

  // Domaine du site, auquel les passkeys sont liées (par exemple localhost).
  const domaine = new URL(site).hostname;

  const action = actions[corps.action];
  if (!action) {
    return repondre(400, { erreur: 'Action inconnue.' });
  }

  try {
    return repondre(200, await action(corps, site, domaine, requete));
  } catch (erreur) {
    // Erreur prévue, avec un message destiné à l'utilisateur.
    if (erreur instanceof ErreurUtilisateur) {
      return repondre(400, { erreur: erreur.message });
    }
    // Erreur imprévue, détaillée seulement dans les journaux de Supabase.
    console.error(erreur);
    return repondre(500, { erreur: 'Erreur interne. Réessayez dans un instant.' });
  }
});

// Erreur dont le message peut être montré à l'utilisateur.
class ErreurUtilisateur extends Error {}

// ---------------------------------------------------------------------------
// Inscription
// ---------------------------------------------------------------------------

// Inscription, étape 1
// Vérifie le formulaire, crée un défi aléatoire, l'enregistre, puis renvoie au navigateur
// les options dont l'appareil a besoin pour créer la passkey.
async function inscriptionOptions(corps, site, domaine) {
  // Nettoyage des champs, puis vérification.
  // Le navigateur vérifie déjà, mais ses contrôles peuvent être contournés.
  const prenom = String(corps.prenom ?? '').trim();
  const nom = String(corps.nom ?? '').trim();
  const courriel = String(corps.courriel ?? '').trim().toLowerCase();

  if (prenom.length < 1 || prenom.length > 50 || nom.length < 1 || nom.length > 50) {
    throw new ErreurUtilisateur('Indiquez un prénom et un nom de 50 caractères au plus.');
  }
  if (courriel.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel)) {
    throw new ErreurUtilisateur('Indiquez une adresse courriel valide.');
  }

  // Un courriel déjà utilisé est refusé avant que l'appareil crée une passkey inutile.
  const { data: existe, error } = await supabase.rpc('courriel_existe', { courriel });
  if (error) throw error;
  if (existe) {
    throw new ErreurUtilisateur('Un compte existe déjà avec ce courriel. Connectez-vous avec votre passkey.');
  }

  // Options de création de la passkey, avec un défi aléatoire généré par SimpleWebAuthn.
  const options = await generateRegistrationOptions({
    rpName: 'Noclone',             // nom affiché par l'appareil
    rpID: domaine,                 // domaine auquel la passkey sera liée
    userName: courriel,            // identifiant affiché dans le gestionnaire de passkeys
    userDisplayName: `${prenom} ${nom}`,
    attestationType: 'none',       // inutile de connaître le modèle de l'appareil
    timeout: DUREE_DEFI * 1000,
    authenticatorSelection: {
      residentKey: 'required',      // passkey enregistrée dans l'appareil, connexion sans courriel
      userVerification: 'required', // empreinte, visage ou NIP obligatoire
    },
  });

  // Le défi est enregistré pour être comparé à la réponse de l'appareil à l'étape suivante.
  // On y garde aussi le formulaire, qui servira à créer le compte une fois la passkey vérifiée.
  const defiId = await memoriserDefi('inscription', options.challenge, domaine, {
    prenom,
    nom,
    courriel,
    identifiant_webauthn: options.user.id,
  });

  // Le navigateur renverra defiId avec la réponse de l'appareil.
  return { defiId, options };
}

// Inscription, étape 2
// Vérifie la passkey créée par l'appareil, puis crée le compte, la fiche client et la passkey.
async function inscriptionVerifier(corps, site, domaine) {
  const defi = await consommerDefi(corps.defiId, 'inscription', domaine);
  const { prenom, nom, courriel, identifiant_webauthn } = defi.donnees;

  // Vérification par SimpleWebAuthn
  // le défi, l'origine (anti-hameçonnage), le domaine et la vérification de l'utilisateur.
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: corps.reponse,
      expectedChallenge: defi.valeur,
      expectedOrigin: site,
      expectedRPID: domaine,
      requireUserVerification: true,
    });
  } catch (erreur) {
    console.warn('Inscription refusée', erreur);
    throw new ErreurUtilisateur('La passkey n’a pas pu être vérifiée. Recommencez.');
  }
  if (!verification.verified) {
    throw new ErreurUtilisateur('La passkey n’a pas pu être vérifiée. Recommencez.');
  }
  const passkey = verification.registrationInfo.credential;

  // Création du compte dans Supabase Auth, sans mot de passe.
  const { data: compte, error: erreurCompte } = await supabase.auth.admin.createUser({
    email: courriel,
    email_confirm: true,
  });
  if (erreurCompte) {
    if (erreurCompte.code === 'email_exists') {
      throw new ErreurUtilisateur('Un compte existe déjà avec ce courriel. Connectez-vous avec votre passkey.');
    }
    throw erreurCompte;
  }
  const clientId = compte.user.id;

  // Fiche client, puis passkey. Si l'une échoue, le compte est supprimé pour ne rien laisser à moitié.
  // La fiche client déclenche aussi la création des comptes de démonstration (T03).
  try {
    const { error: erreurClient } = await supabase
      .from('clients')
      .insert({ id: clientId, prenom, nom });
    if (erreurClient) throw erreurClient;

    const { error: erreurPasskey } = await supabase.from('passkeys').insert({
      client_id: clientId,
      identifiant_webauthn,
      identifiant_passkey: passkey.id,
      cle_publique: isoBase64URL.fromBuffer(passkey.publicKey),
      compteur_signatures: passkey.counter,
      transports: passkey.transports ?? [],
    });
    if (erreurPasskey) throw erreurPasskey;
  } catch (erreur) {
    await supabase.auth.admin.deleteUser(clientId);
    throw erreur;
  }

  return { tokenHash: await jetonDeSession(courriel) };
}

// ---------------------------------------------------------------------------
// Connexion
// ---------------------------------------------------------------------------

// Connexion, étape 1
// Crée un défi aléatoire à faire signer par la passkey.
async function connexionOptions(corps, site, domaine) {
  const options = await generateAuthenticationOptions({
    rpID: domaine,
    userVerification: 'required', // empreinte, visage ou NIP obligatoire
    timeout: DUREE_DEFI * 1000,
    // Aucune liste de passkeys, le navigateur propose lui-même celles qu'il connaît pour ce site.
    // Personne n'a donc à saisir de courriel, et on ne révèle pas qui possède un compte.
  });

  const defiId = await memoriserDefi('connexion', options.challenge, domaine);
  return { defiId, options };
}

// Connexion, étape 2
// Vérifie la signature produite par la passkey, puis ouvre la session.
async function connexionVerifier(corps, site, domaine) {
  const reponse = verifierFormatReponse(corps.reponse);
  const defi = await consommerDefi(corps.defiId, 'connexion', domaine);

  // Retrouver la passkey grâce à son identifiant.
  const { data: passkey, error } = await supabase
    .from('passkeys')
    .select('id, client_id, identifiant_webauthn, identifiant_passkey, cle_publique, compteur_signatures, transports')
    .eq('identifiant_passkey', reponse.id)
    .maybeSingle();
  if (error) throw error;
  if (!passkey) {
    throw new ErreurUtilisateur('Cette passkey n’est liée à aucun compte Noclone. Ouvrez un compte ou choisissez une autre passkey.');
  }

  await verifierSignature(reponse, defi, site, domaine, passkey);

  // Courriel du compte, nécessaire pour ouvrir la session.
  const { data: compte, error: erreurCompte } = await supabase.auth.admin.getUserById(passkey.client_id);
  if (erreurCompte) throw erreurCompte;

  return { tokenHash: await jetonDeSession(compte.user.email) };
}

// ---------------------------------------------------------------------------
// Confirmation d'une opération sensible (T15)
// ---------------------------------------------------------------------------

// Confirmation, étape 1
// Le client doit être connecté. Crée un défi que seules ses propres passkeys peuvent signer.
async function confirmationOptions(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);

  // Nom court de l'opération, par exemple ouvrir-coffre ou annuler-delai.
  const operation = String(corps.operation ?? '');
  if (!/^[a-z-]{1,50}$/.test(operation)) {
    throw new ErreurUtilisateur('Opération inconnue.');
  }

  // Détails facultatifs de l'opération, par exemple le montant et le motif d'une demande d'argent.
  // Ils sont enregistrés avec la confirmation, et la fonction SQL vérifie qu'ils n'ont pas changé.
  const details = corps.details ?? {};
  if (typeof details !== 'object' || Array.isArray(details) || JSON.stringify(details).length > 1000) {
    throw new ErreurUtilisateur('Détails de l’opération invalides.');
  }

  const { data: passkeys, error } = await supabase
    .from('passkeys')
    .select('identifiant_passkey, transports')
    .eq('client_id', clientId);
  if (error) throw error;
  if (passkeys.length === 0) {
    throw new ErreurUtilisateur('Aucune passkey n’est enregistrée sur ce compte.');
  }

  // Le défi contient une partie aléatoire et l'empreinte SHA-256 de l'opération et de ses détails.
  // La signature de la passkey couvre donc aussi le contenu, par exemple le montant demandé.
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
    userVerification: 'required', // empreinte, visage ou NIP obligatoire
    timeout: DUREE_DEFI * 1000,
    // Seules les passkeys du client connecté sont acceptées.
    allowCredentials: passkeys.map((passkey) => ({
      id: passkey.identifiant_passkey,
      transports: passkey.transports,
    })),
  });

  // Le défi est lié au client et à l'opération, il ne peut pas servir à autre chose.
  const defiId = await memoriserDefi('confirmation', options.challenge, domaine, {
    client_id: clientId,
    operation,
    details,
  });
  return { defiId, options };
}

// Confirmation, étape 2
// Vérifie la signature, puis enregistre une confirmation à usage unique pour cette opération.
// La fonction SQL qui réalise l'opération l'utilise avec utiliser_confirmation().
async function confirmationVerifier(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);
  const reponse = verifierFormatReponse(corps.reponse);
  const defi = await consommerDefi(corps.defiId, 'confirmation', domaine);

  // Le défi doit avoir été créé pour ce même client.
  if (defi.donnees.client_id !== clientId) {
    throw new ErreurUtilisateur('La demande a expiré. Recommencez.');
  }

  // La passkey doit appartenir au client connecté.
  const { data: passkey, error } = await supabase
    .from('passkeys')
    .select('id, client_id, identifiant_webauthn, identifiant_passkey, cle_publique, compteur_signatures, transports')
    .eq('identifiant_passkey', reponse.id)
    .eq('client_id', clientId)
    .maybeSingle();
  if (error) throw error;
  if (!passkey) {
    throw new ErreurUtilisateur('Cette passkey n’appartient pas à votre compte.');
  }

  await verifierSignature(reponse, defi, site, domaine, passkey);

  // Les confirmations expirées et jamais utilisées sont supprimées au passage.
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
// ---------------------------------------------------------------------------

// Ajout, étape 1
// Le client doit être connecté et avoir confirmé avec une de ses passkeys (opération ajouter-passkey).
// Un pirate qui aurait volé la session ne peut donc pas ajouter sa propre passkey au compte.
async function ajoutOptions(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);

  // La confirmation est utilisée et supprimée dans la même requête, elle ne sert qu'une fois.
  const formatUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const confirmationId = String(corps.confirmationId ?? '');
  const { data: confirmation, error: erreurConfirmation } = formatUuid.test(confirmationId)
    ? await supabase
        .from('confirmations')
        .delete()
        .eq('id', confirmationId)
        .eq('client_id', clientId)
        .eq('operation', 'ajouter-passkey')
        .gt('date_expiration', new Date().toISOString())
        .select('id')
        .maybeSingle()
    : { data: null, error: null };
  if (erreurConfirmation) throw erreurConfirmation;
  if (!confirmation) {
    throw new ErreurUtilisateur('Confirmez d’abord avec une de vos passkeys.');
  }

  const { data: compte, error: erreurCompte } = await supabase.auth.admin.getUserById(clientId);
  if (erreurCompte) throw erreurCompte;

  const { options, identifiantWebauthn } = await optionsNouvellePasskey(
    clientId,
    compte.user.email ?? '',
    domaine,
  );
  const defiId = await memoriserDefi('ajout', options.challenge, domaine, {
    client_id: clientId,
    identifiant_webauthn: identifiantWebauthn,
  });
  return { defiId, options };
}

// Ajout, étape 2
// Vérifie la nouvelle passkey créée par l'appareil, puis l'enregistre pour ce client.
async function ajoutVerifier(corps, site, domaine, requete) {
  const clientId = await clientConnecte(requete);
  const defi = await consommerDefi(corps.defiId, 'ajout', domaine);
  if (defi.donnees.client_id !== clientId) {
    throw new ErreurUtilisateur('La demande a expiré. Recommencez.');
  }

  await enregistrerNouvellePasskey(corps.reponse, defi, site, domaine, clientId);
  return { ajoutee: true };
}

// ---------------------------------------------------------------------------
// Récupération du compte avec un code de récupération (T15)
// ---------------------------------------------------------------------------

// Récupération, étape 1
// Le client a perdu toutes ses passkeys. Il donne son courriel et son code de récupération,
// noté sur papier. Si les deux correspondent, on prépare une nouvelle passkey pour son compte.
// Le message d'erreur est le même dans tous les cas, pour ne pas révéler qui a un compte.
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

  const { options, identifiantWebauthn } = await optionsNouvellePasskey(clientId, courriel, domaine);

  // Le code n'est utilisé qu'à l'étape suivante, une fois la nouvelle passkey vérifiée,
  // pour qu'une opération annulée ne le fasse pas perdre.
  const defiId = await memoriserDefi('recuperation', options.challenge, domaine, {
    client_id: clientId,
    identifiant_webauthn: identifiantWebauthn,
    empreinte,
  });
  return { defiId, options };
}

// Récupération, étape 2
// Vérifie la nouvelle passkey, utilise le code (une seule fois), enregistre la passkey
// et ouvre la session.
async function recuperationVerifier(corps, site, domaine) {
  const defi = await consommerDefi(corps.defiId, 'recuperation', domaine);
  const clientId = defi.donnees.client_id;

  await enregistrerNouvellePasskey(corps.reponse, defi, site, domaine, clientId, async () => {
    const { data: utilise, error } = await supabase.rpc('utiliser_code_recuperation', {
      client: clientId,
      empreinte_code: defi.donnees.empreinte,
    });
    if (error) throw error;
    if (!utilise) {
      throw new ErreurUtilisateur('Ce code de récupération a déjà servi. Générez-en un nouveau.');
    }
  });

  const { data: compte, error: erreurCompte } = await supabase.auth.admin.getUserById(clientId);
  if (erreurCompte) throw erreurCompte;
  return { tokenHash: await jetonDeSession(compte.user.email) };
}

// ---------------------------------------------------------------------------
// Outils communs
// ---------------------------------------------------------------------------

// Identifiant du client connecté, retrouvé grâce au jeton de session que le site envoie
// automatiquement. Supabase Auth vérifie que le jeton est authentique et n'a pas expiré.
async function clientConnecte(requete) {
  const jeton = (requete.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const { data, error } = await supabase.auth.getUser(jeton);
  if (error || !data.user) {
    throw new ErreurUtilisateur('Votre session a expiré. Reconnectez-vous.');
  }
  return data.user.id;
}

// Options de création d'une passkey supplémentaire pour un client existant (ajout et récupération).
// La nouvelle passkey garde le même identifiant de compte que les autres, et l'appareil
// refuse d'en créer une deuxième là où il en a déjà une (excludeCredentials).
async function optionsNouvellePasskey(clientId, courriel, domaine) {
  const { data: passkeys, error } = await supabase
    .from('passkeys')
    .select('identifiant_webauthn, identifiant_passkey, transports')
    .eq('client_id', clientId);
  if (error) throw error;

  const { data: client, error: erreurClient } = await supabase
    .from('clients')
    .select('prenom, nom')
    .eq('id', clientId)
    .single();
  if (erreurClient) throw erreurClient;

  const options = await generateRegistrationOptions({
    rpName: 'Noclone',
    rpID: domaine,
    // Même identifiant de compte que les autres passkeys, ou un nouveau s'il n'y en a plus.
    userID: passkeys.length > 0 ? isoBase64URL.toBuffer(passkeys[0].identifiant_webauthn) : undefined,
    userName: courriel,
    userDisplayName: `${client.prenom} ${client.nom}`,
    attestationType: 'none',
    timeout: DUREE_DEFI * 1000,
    excludeCredentials: passkeys.map((passkey) => ({
      id: passkey.identifiant_passkey,
      transports: passkey.transports,
    })),
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'required',
    },
  });
  return { options, identifiantWebauthn: options.user.id };
}

// Vérifie une nouvelle passkey créée par l'appareil, puis l'enregistre pour ce client.
// avantEnregistrement est appelée entre les deux, par exemple pour utiliser le code de récupération.
async function enregistrerNouvellePasskey(reponse, defi, site, domaine, clientId, avantEnregistrement = null) {
  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: reponse,
      expectedChallenge: defi.valeur,
      expectedOrigin: site,
      expectedRPID: domaine,
      requireUserVerification: true,
    });
  } catch (erreur) {
    console.warn('Nouvelle passkey refusée', erreur);
    throw new ErreurUtilisateur('La passkey n’a pas pu être vérifiée. Recommencez.');
  }
  if (!verification.verified) {
    throw new ErreurUtilisateur('La passkey n’a pas pu être vérifiée. Recommencez.');
  }
  if (avantEnregistrement) await avantEnregistrement();

  const passkey = verification.registrationInfo.credential;
  const { error } = await supabase.from('passkeys').insert({
    client_id: clientId,
    identifiant_webauthn: defi.donnees.identifiant_webauthn,
    identifiant_passkey: passkey.id,
    cle_publique: isoBase64URL.fromBuffer(passkey.publicKey),
    compteur_signatures: passkey.counter,
    transports: passkey.transports ?? [],
  });
  if (error) {
    if (error.code === '23505') {
      throw new ErreurUtilisateur('Cette passkey est déjà enregistrée.');
    }
    throw error;
  }
}

// Empreinte SHA-256 d'un code de récupération, sans tirets ni espaces et en majuscules.
// Renvoie null si le code n'a pas le bon format (24 caractères hexadécimaux).
async function empreinteCode(code) {
  const propre = String(code ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (!/^[0-9A-F]{24}$/.test(propre)) return null;
  const empreinte = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(propre));
  return [...new Uint8Array(empreinte)].map((octet) => octet.toString(16).padStart(2, '0')).join('');
}

// Vérifie que la réponse de l'appareil a la forme attendue avant de l'utiliser.
function verifierFormatReponse(reponse) {
  if (typeof reponse?.id !== 'string' || typeof reponse?.response !== 'object') {
    throw new ErreurUtilisateur('Réponse de l’appareil incomplète.');
  }
  return reponse;
}

// Vérifie la signature produite par une passkey, puis met à jour son compteur.
// Sert à la connexion et aux confirmations.
async function verifierSignature(reponse, defi, site, domaine, passkey) {
  // L'appareil renvoie l'identifiant du compte associé à la passkey, il doit correspondre.
  const userHandle = reponse.response.userHandle;
  if (userHandle && userHandle !== passkey.identifiant_webauthn) {
    throw new ErreurUtilisateur('Cette passkey ne correspond pas au compte attendu.');
  }

  // Vérification par SimpleWebAuthn
  // le défi, l'origine, le domaine, la vérification de l'utilisateur,
  // la signature avec la clé publique et le compteur (anti-clonage).
  let verification;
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
    throw new ErreurUtilisateur('La signature de la passkey est invalide.');
  }
  if (!verification.verified) {
    throw new ErreurUtilisateur('La signature de la passkey est invalide.');
  }

  // Mise à jour du compteur et de la date de dernière utilisation.
  await supabase
    .from('passkeys')
    .update({
      compteur_signatures: verification.authenticationInfo.newCounter,
      date_derniere_utilisation: new Date().toISOString(),
    })
    .eq('id', passkey.id);
}

// Supabase Auth ne sait pas qu'on vient de vérifier une passkey. On lui demande donc,
// avec la clé secrète, un jeton de connexion à usage unique (celui d'un lien magique,
// mais aucun courriel n'est envoyé). Le navigateur l'échange contre une session avec verifyOtp().
async function jetonDeSession(courriel) {
  const { data, error } = await supabase.auth.admin.generateLink({ type: 'magiclink', email: courriel });
  if (error) throw error;
  return data.properties.hashed_token;
}

// Enregistre un défi dans la table defis et renvoie son identifiant.
// Les défis expirés, par exemple d'une opération annulée, sont supprimés au passage.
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

// Récupère le défi et le supprime dans la même requête, il ne peut donc servir qu'une fois.
async function consommerDefi(defiId, type, domaine) {
  const formatUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (typeof defiId !== 'string' || !formatUuid.test(defiId)) {
    throw new ErreurUtilisateur('La demande a expiré. Recommencez.');
  }

  const { data: defi, error } = await supabase
    .from('defis')
    .delete()
    .eq('id', defiId)
    .eq('type', type)
    .eq('domaine', domaine)
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!defi || new Date(defi.date_expiration) < new Date()) {
    throw new ErreurUtilisateur('La demande a expiré. Recommencez.');
  }
  return defi;
}
