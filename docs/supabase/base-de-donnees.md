# Base de données

## Vue d'ensemble

Noclone garde ses données dans Supabase, une base PostgreSQL avec Supabase Auth pour les courriels et les sessions. Les 20 tables du schéma `public` ajoutent la fiche du client, ses passkeys, ses comptes fictifs, ses amis checkés et les protections contre la fraude.

```mermaid
erDiagram
    auth_users["auth.users"] {
        uuid id PK
        text email
    }
    auth_users ||--o| clients : "fiche"
    clients ||--o{ passkeys : "enregistre"
    clients ||--o{ confirmations : "obtient"
    clients ||--o| codes_recuperation : "garde"
    clients ||--o{ comptes : "possède"
    comptes ||--o{ operations : "historique"
    comptes ||--o{ virements : "envoie"
    comptes ||--o{ retraits_coffre : "coffre"
    clients ||--o{ virements : "reçoit"
    comptes ||--o{ cartes : "débitée par"
    clients ||--o{ codes_check : "affiche"
    clients ||--o{ amis : "client_id"
    clients ||--o{ amis : "ami_id"
    clients ||--o{ demandes_argent : "auteur_id"
    clients ||--o{ demandes_argent : "destinataire_id"
    demandes_argent ||--o| comptes_demandes : "compte visé"
    comptes ||--o{ comptes_demandes : "reçoit"
    demandes_argent |o--o{ virements : "payée par"
    clients ||--o{ dettes : "creancier_id"
    clients ||--o{ dettes : "debiteur_id"
    virements |o--o{ dettes : "règle"
    clients ||--o{ appels_banque : "reçoit"
    clients ||--o| anges_gardiens : "client_id"
    clients ||--o| codes_ouverture : "active"
    clients ||--o{ sessions_code : "ouvre"
    clients ||--o{ ouvertures_detresse : "historique"
    clients ||--o{ anges_gardiens : "ange_id"
    defis {
        uuid id PK
        text type
        timestamptz date_expiration
    }
```

La table `defis` n'est reliée à aucune autre, un défi ne vit que le temps d'une cérémonie WebAuthn. Supprimer un compte `auth.users` supprime en cascade sa fiche et tout ce qui en dépend.

Les montants sont toujours en cents, dans un entier `bigint`, pour éviter les erreurs d'arrondi.

## Tables

### Identité et accès

#### `clients`

La fiche d'identité du client, une seule par compte Supabase Auth.

| Colonne         | Type        | Description                                                  |
| --------------- | ----------- | ------------------------------------------------------------ |
| `id`            | uuid        | Clé primaire, identique à l'`id` du compte dans `auth.users` |
| `prenom`        | text        | Prénom, de 1 à 50 caractères                                 |
| `nom`           | text        | Nom, de 1 à 50 caractères                                    |
| `date_creation` | timestamptz | Date d'ouverture du compte                                   |

#### `passkeys`

Les passkeys d'un client, une par appareil, dont seule la clé publique est gardée.

| Colonne                     | Type        | Description                                                        |
| --------------------------- | ----------- | ------------------------------------------------------------------ |
| `id`                        | bigint      | Clé primaire, générée automatiquement                              |
| `client_id`                 | uuid        | Client propriétaire, vers `clients.id`                             |
| `identifiant_webauthn`      | text        | Identifiant aléatoire remis à l'appareil, jamais le courriel       |
| `identifiant_passkey`       | text        | Identifiant choisi par l'appareil, unique                          |
| `cle_publique`              | text        | Clé publique qui vérifie les signatures                            |
| `compteur_signatures`       | bigint      | Compteur de l'appareil, un recul signale une passkey copiée        |
| `transports`                | text[]      | Moyens de communication de l'appareil, par exemple `internal`      |
| `date_creation`             | timestamptz | Date d'enregistrement                                              |
| `date_derniere_utilisation` | timestamptz | Dernière connexion ou confirmation avec cette passkey, vide sinon |

#### `defis`

Les défis WebAuthn en attente, que la fonction Edge `passkeys` crée puis supprime dès leur utilisation.

| Colonne           | Type        | Description                                                                    |
| ----------------- | ----------- | ------------------------------------------------------------------------------ |
| `id`              | uuid        | Clé primaire, transmise au navigateur                                          |
| `type`            | text        | `inscription`, `connexion`, `confirmation`, `ajout` ou `recuperation`          |
| `valeur`          | text        | Défi aléatoire que l'appareil doit signer                                      |
| `domaine`         | text        | Domaine du site qui a demandé le défi                                          |
| `donnees`         | jsonb       | Données liées, comme le formulaire d'inscription ou l'opération à confirmer   |
| `date_expiration` | timestamptz | Au-delà, le défi est refusé                                                    |

#### `confirmations`

Les confirmations par passkey obtenues pour une opération sensible et pas encore utilisées.

| Colonne           | Type        | Description                                                            |
| ----------------- | ----------- | ---------------------------------------------------------------------- |
| `id`              | uuid        | Clé primaire, transmise à la fonction SQL de l'opération               |
| `client_id`       | uuid        | Client qui a signé, vers `clients.id`                                  |
| `operation`       | text        | Nom court en minuscules et tirets, par exemple `demande-argent`        |
| `date_expiration` | timestamptz | Au-delà, la confirmation est refusée                                   |
| `details`         | jsonb       | Détails signés avec l'opération, comme le destinataire et le montant  |

Envoyer de l'argent demande aussi une confirmation signée. Pour un virement, l'opération `envoyer-virement` signe le compte, le bénéficiaire, le montant, le motif et le délai. Pour le paiement d'une demande, l'opération `payer-demande` signe la demande et le compte qui paie. Une confirmation obtenue pour un montant ne sert donc pas pour un autre. Annuler un virement et refuser une demande restent sans passkey, pour qu'on puisse toujours se protéger vite.

#### `codes_recuperation`

Le code de récupération de chaque client, dont seule l'empreinte SHA-256 est gardée.

| Colonne         | Type        | Description                                               |
| --------------- | ----------- | --------------------------------------------------------- |
| `client_id`     | uuid        | Clé primaire, vers `clients.id`, un seul code par client  |
| `empreinte`     | text        | Empreinte SHA-256 du code, jamais le code lui-même        |
| `date_creation` | timestamptz | Date du dernier code généré                               |

### Comptes et argent

#### `comptes`

Les comptes bancaires fictifs d'un client.

| Colonne         | Type        | Description                                 |
| --------------- | ----------- | ------------------------------------------- |
| `id`            | uuid        | Clé primaire                                |
| `client_id`     | uuid        | Client propriétaire, vers `clients.id`      |
| `type`          | text        | `cheque`, `epargne`, `coffre` ou `factice`  |
| `nom`           | text        | Nom affiché, par exemple « Compte chèques » |
| `date_creation` | timestamptz | Date d'ouverture                            |

#### `operations`

L'historique de chaque compte, dont la somme donne le solde.

| Colonne          | Type        | Description                                                  |
| ---------------- | ----------- | ------------------------------------------------------------ |
| `id`             | bigint      | Clé primaire, générée automatiquement                        |
| `compte_id`      | uuid        | Compte concerné, vers `comptes.id`                           |
| `libelle`        | text        | Description, par exemple « Loyer »                           |
| `montant_cents`  | bigint      | Positif pour une entrée, négatif pour une sortie, jamais nul |
| `categorie`      | text        | Catégorie, par exemple « Logement », peut être vide          |
| `date_operation` | timestamptz | Date de l'opération                                          |

#### `virements`

Les virements vers un ami checké, qui attendent la fin de leur délai avant de devenir deux opérations.

| Colonne            | Type        | Description                                                                    |
| ------------------ | ----------- | ------------------------------------------------------------------------------ |
| `id`               | uuid        | Clé primaire                                                                   |
| `compte_id`        | uuid        | Compte débité, vers `comptes.id`                                               |
| `beneficiaire_id`  | uuid        | Ami qui reçoit l'argent, vers `clients.id`                                     |
| `montant_cents`    | bigint      | Montant, toujours positif                                                      |
| `motif`            | text        | Motif, 140 caractères au plus, vide par défaut                                 |
| `statut`           | text        | `en_attente`, `execute` ou `annule`                                            |
| `date_creation`    | timestamptz | Date de la demande de virement                                                 |
| `date_execution`   | timestamptz | Fin du délai de sécurité                                                       |
| `demande_id`       | uuid        | Demande d'argent payée par ce virement, vers `demandes_argent.id`, vide sinon  |
| `approbation`      | text        | `en_attente`, `approuve` ou `refuse` si l'ange gardien doit répondre, vide sinon |
| `date_approbation` | timestamptz | Date de la réponse de l'ange gardien                                           |

#### `retraits_coffre`

Les demandes de retrait d'un coffre, qui s'ouvrent après leur délai. Un coffre est un compte de type `coffre`, et son argent ne sort que par ces demandes.

| Colonne          | Type        | Description                                                             |
| ---------------- | ----------- | ----------------------------------------------------------------------- |
| `id`             | uuid        | Clé primaire                                                            |
| `coffre_id`      | uuid        | Coffre à ouvrir, vers `comptes.id`                                      |
| `montant_cents`  | bigint      | Montant, toujours positif                                               |
| `statut`         | text        | `en_attente`, `execute` ou `annule`                                     |
| `date_demande`   | timestamptz | Date de la demande                                                      |
| `date_ouverture` | timestamptz | Fin du délai, quand l'argent passe sur le compte chèques                |
| `appareil`       | text        | En-tête user-agent de la demande, 300 caractères au plus, vide par défaut |

#### `cartes`

Les cartes bancaires fictives, chacune liée au compte qu'elle débite.

| Colonne           | Type    | Description                                                     |
| ----------------- | ------- | --------------------------------------------------------------- |
| `id`              | uuid    | Clé primaire                                                    |
| `compte_id`       | uuid    | Compte débité, vers `comptes.id`                                |
| `couleur`         | text    | `cobalt`, `emerald`, `cherry` ou `lavender`, `cobalt` par défaut |
| `bloquee`         | boolean | Vrai quand le client a bloqué la carte                          |
| `date_expiration` | date    | Quatre ans après la création                                    |
| `numero`          | text    | 16 chiffres, unique, validé par le contrôle de Luhn             |
| `surnom`          | text    | Surnom choisi par le client, de 1 à 30 caractères, vide sinon   |
| `cvv`             | text    | Code de 3 chiffres tiré au hasard                               |

### Amis

#### `amis`

Les amis checkés, avec une ligne dans chaque sens pour chaque paire.

| Colonne      | Type        | Description                                   |
| ------------ | ----------- | --------------------------------------------- |
| `client_id`  | uuid        | Client, vers `clients.id`                     |
| `ami_id`     | uuid        | Ami checké, vers `clients.id`, jamais soi-même |
| `date_check` | timestamptz | Date du dernier Check entre les deux          |

La clé primaire est le couple `client_id` et `ami_id`.

#### `codes_check`

Les codes affichés en QR pendant un Check, à usage unique.

| Colonne           | Type        | Description                                       |
| ----------------- | ----------- | ------------------------------------------------- |
| `code`            | text        | Clé primaire, 32 caractères hexadécimaux au hasard |
| `client_id`       | uuid        | Client qui affiche le code, vers `clients.id`     |
| `date_expiration` | timestamptz | Au-delà, le code est refusé                       |

#### `demandes_argent`

Les demandes d'argent signées par la passkey de leur auteur, adressées à un ami checké.

| Colonne           | Type        | Description                                       |
| ----------------- | ----------- | ------------------------------------------------- |
| `id`              | uuid        | Clé primaire, présente dans le lien envoyé à l'ami |
| `auteur_id`       | uuid        | Client qui demande l'argent, vers `clients.id`    |
| `destinataire_id` | uuid        | Ami qui doit payer, vers `clients.id`             |
| `montant_cents`   | bigint      | Montant, de 1 à 100 000 cents                     |
| `motif`           | text        | Motif, de 1 à 100 caractères                      |
| `date_creation`   | timestamptz | Date de la demande                                |
| `statut`          | text        | `en_attente`, `payee` ou `refusee`                |

#### `comptes_demandes`

Le compte choisi par l'auteur pour recevoir le paiement d'une demande, rangé à part pour rester privé.

| Colonne      | Type | Description                                         |
| ------------ | ---- | --------------------------------------------------- |
| `demande_id` | uuid | Clé primaire, vers `demandes_argent.id`             |
| `compte_id`  | uuid | Compte de l'auteur qui recevra l'argent, vers `comptes.id` |

#### `dettes`

Les dépenses de Quittes, notées entre deux amis checkés. Une dépense compte seulement une fois validée par la personne qui doit.

| Colonne           | Type        | Description                                                              |
| ----------------- | ----------- | ------------------------------------------------------------------------ |
| `id`              | uuid        | Clé primaire                                                             |
| `creancier_id`    | uuid        | Client qui a avancé l'argent, vers `clients.id`                          |
| `debiteur_id`     | uuid        | Ami qui doit cet argent, vers `clients.id`, jamais soi-même              |
| `montant_cents`   | bigint      | Montant, de 1 à 100 000 cents                                            |
| `motif`           | text        | Motif, de 1 à 100 caractères                                             |
| `statut`          | text        | `proposee`, `validee` ou `refusee`                                       |
| `date_creation`   | timestamptz | Date d'inscription                                                       |
| `date_validation` | timestamptz | Date de la validation par passkey, vide sinon                            |
| `virement_id`     | uuid        | Dernier virement de règlement, vers `virements.id`, vide au départ       |

Le statut ne dit pas si une dépense est réglée, car cela dépend de son virement. `mes_dettes()` calcule cet état à la lecture. Une dépense validée est en cours de règlement si son virement est en attente, et réglée s'il est exécuté. Elle redevient due s'il est annulé.

### Protections

#### `appels_banque`

Les appels en cours d'un conseiller Noclone, que le client vérifie avec « Est-ce vraiment nous ? ».

| Colonne      | Type        | Description                                  |
| ------------ | ----------- | -------------------------------------------- |
| `id`         | uuid        | Clé primaire                                 |
| `client_id`  | uuid        | Client appelé, vers `clients.id`             |
| `conseiller` | text        | Prénom du conseiller, de 1 à 50 caractères   |
| `code`       | text        | Code de 4 chiffres que le conseiller doit lire |
| `date_debut` | timestamptz | Début de l'appel                             |
| `date_fin`   | timestamptz | Fin prévue de l'appel                        |

#### `anges_gardiens`

L'ange gardien de chaque client, un ami checké qui doit approuver les gros virements.

| Colonne        | Type        | Description                                                  |
| -------------- | ----------- | ------------------------------------------------------------ |
| `client_id`    | uuid        | Clé primaire, client protégé, vers `clients.id`              |
| `ange_id`      | uuid        | Ami checké qui approuve, vers `clients.id`, jamais soi-même  |
| `seuil_cents`  | bigint      | Montant à partir duquel l'accord est demandé, plus que 0     |
| `date_retrait` | timestamptz | Fin de la protection demandée par le client, vide si active |

#### `codes_ouverture`

Les deux codes d'ouverture d'un client qui a activé le code de détresse. La base ne garde que leur empreinte bcrypt.

| Colonne              | Type        | Description                                              |
| -------------------- | ----------- | -------------------------------------------------------- |
| `client_id`          | uuid        | Clé primaire, vers `clients.id`                          |
| `empreinte_habituel` | text        | Empreinte bcrypt du code habituel, jamais lisible        |
| `empreinte_detresse` | text        | Empreinte bcrypt du code de détresse, jamais lisible     |
| `date_activation`    | timestamptz | Date de la dernière activation                           |
| `essais_rates`       | int         | Codes faux depuis le dernier bon code                    |
| `date_blocage`       | timestamptz | Fin du blocage après 5 codes faux, vide sinon            |

#### `sessions_code`

Le mode de chaque session Supabase, donné par le dernier code tapé dans cette session.

| Colonne      | Type        | Description                                                  |
| ------------ | ----------- | ------------------------------------------------------------ |
| `session_id` | uuid        | Clé primaire, identifiant de la session dans `auth.jwt()`    |
| `client_id`  | uuid        | Client de la session, vers `clients.id`                      |
| `mode`       | text        | `normal` ou `detresse`                                       |
| `date_code`  | timestamptz | Date du dernier code tapé                                    |

#### `ouvertures_detresse`

Chaque ouverture avec le code de détresse. Elle reste après la désactivation des codes.

| Colonne     | Type        | Description                                                      |
| ----------- | ----------- | ---------------------------------------------------------------- |
| `id`        | uuid        | Clé primaire                                                     |
| `client_id` | uuid        | Client concerné, vers `clients.id`                               |
| `date`      | timestamptz | Date de l'ouverture                                              |
| `appareil`  | text        | En-tête user-agent de la requête, 300 caractères au plus         |

## Règles d'accès

Le RLS est activé sur les 20 tables. Toutes les politiques visent le rôle `authenticated`, un visiteur sans session ne lit donc rien. Aucune table n'a de politique d'insertion, de mise à jour ou de suppression, et le navigateur ne peut rien y écrire directement.

| Table                | Lecture depuis le navigateur                                       | Écriture depuis le navigateur |
| -------------------- | ------------------------------------------------------------------ | ----------------------------- |
| `clients`            | Sa propre fiche, et le prénom et le nom de ses amis checkés         | Aucune                        |
| `passkeys`           | Ses propres passkeys                                               | Aucune                        |
| `defis`              | Aucune                                                             | Aucune                        |
| `confirmations`      | Aucune                                                             | Aucune                        |
| `codes_recuperation` | Sa propre ligne, avec l'empreinte et la date, jamais le code        | Aucune                        |
| `comptes`            | Ses propres comptes, seulement les comptes factices en détresse    | Aucune                        |
| `operations`         | Les opérations de ses comptes                                      | Aucune                        |
| `virements`          | Les virements envoyés depuis ses comptes                           | Aucune                        |
| `retraits_coffre`    | Les retraits de ses coffres                                        | Aucune                        |
| `cartes`             | Les cartes de ses comptes                                          | Aucune                        |
| `amis`               | Ses propres lignes, où il est `client_id`                          | Aucune                        |
| `codes_check`        | Aucune                                                             | Aucune                        |
| `demandes_argent`    | Les demandes dont il est l'auteur ou le destinataire, rien en détresse | Aucune                    |
| `dettes`             | Les dépenses où il est créancier ou débiteur, rien en détresse     | Aucune                        |
| `comptes_demandes`   | Aucune                                                             | Aucune                        |
| `appels_banque`      | Ses propres appels                                                 | Aucune                        |
| `anges_gardiens`     | Sa protection, et celles des clients dont il est l'ange gardien, rien en détresse | Aucune         |
| `codes_ouverture`    | Sa date d'activation, jamais les empreintes, rien en détresse      | Aucune                        |
| `sessions_code`      | Ses propres sessions, rien en détresse                             | Aucune                        |
| `ouvertures_detresse` | Ses propres ouvertures, rien en détresse                          | Aucune                        |

Les écritures passent par la fonction Edge `passkeys`, qui utilise la clé secrète après avoir vérifié une passkey, ou par les fonctions SQL ci-dessous. Ces fonctions sont en `security definer` avec un `search_path` fixé, et le droit `execute` est retiré à `public` et à `anon`. Le bénéficiaire d'un virement et l'ange gardien ne lisent pas la table `virements`, ils passent par `virements_entrants()` et `virements_a_approuver()`, qui ne renvoient que ce qu'ils doivent voir.

Une session est en détresse quand le dernier code tapé dans cette session est le code de détresse. `en_detresse()` le dit aux règles de lecture. Les opérations, les cartes, les virements et les retraits de coffre suivent les comptes, car leurs règles passent par `comptes`. Une session en détresse ne voit donc que le faux compte, et une autre session ne le voit jamais. Les amis, les passkeys et la fiche du client restent visibles, pour que le faux compte ressemble au vrai.

## Fonctions SQL

La colonne de vérification dit qui peut appeler la fonction quand elle n'est pas ouverte aux clients connectés.

| Fonction                                                         | Ce qu'elle fait                                                                              | Ce qu'elle vérifie                                                                                 | Tâche |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----- |
| `creer_donnees_demo()`                                           | Ouvre deux comptes avec un mois d'opérations à la création d'une fiche client                | Appelée seulement par le déclencheur `donnees_demo`                                                | T03   |
| `courriel_existe(courriel)`                                      | Dit si un courriel a déjà un compte                                                           | Réservée à la fonction Edge, avec la clé secrète                                                   | T06   |
| `utiliser_confirmation(id, operation)`                           | Consomme une confirmation par passkey et renvoie vrai si elle était valide                    | Propriétaire par `auth.uid()`, même opération, pas expirée, supprimée dans la même requête, refusée en détresse | T15   |
| `utiliser_confirmation_signee(id, operation, details)`           | Comme la précédente, avec les détails signés                                                  | Propriétaire par `auth.uid()`, détails identiques à ceux signés, réservée aux autres fonctions SQL, refusée en détresse | T15   |
| `creer_code_check(id_confirmation)`                              | Crée le code Check du client et remplace l'ancien                                             | Confirmation par passkey `check`                                                                   | T15   |
| `valider_code_check(code, id_confirmation)`                      | Rend les deux clients amis checkés et renvoie le prénom de l'ami                              | Confirmation par passkey `check`, code non expiré et pas le sien, supprimé à l'usage               | T15   |
| `creer_demande_argent(id_confirmation, destinataire, montant, motif)` | Crée une demande d'argent signée                                                         | Ami checké, confirmation par passkey `demande-argent` sur ce destinataire, ce montant et ce motif  | T15   |
| `supprimer_passkey(id_confirmation, id_passkey)`                 | Supprime une passkey du client                                                                | Confirmation par passkey sur cette passkey, propriétaire par `auth.uid()`, jamais la dernière      | T31   |
| `empreinte_code(code)`                                           | Calcule l'empreinte SHA-256 d'un code de récupération                                         | Aucune, fonction de calcul                                                                         | T15   |
| `creer_code_recuperation(id_confirmation)`                       | Génère un nouveau code de récupération et l'affiche une fois                                  | Confirmation par passkey `code-recuperation`                                                       | T15   |
| `verifier_code_recuperation(courriel, empreinte)`                | Renvoie le client qui correspond au courriel et au code                                       | Réservée à la fonction Edge, avec la clé secrète                                                   | T15   |
| `utiliser_code_recuperation(client, empreinte)`                  | Supprime le code une fois la nouvelle passkey vérifiée                                        | Réservée à la fonction Edge, usage unique                                                          | T15   |
| `simuler_appel_banque()`                                         | Crée un appel de conseiller avec un prénom et un code au hasard                               | Propriétaire par `auth.uid()`, remplace l'appel précédent                                          | T34   |
| `terminer_appel_banque()`                                        | Termine l'appel en cours du client                                                            | Propriétaire par `auth.uid()`                                                                      | T34   |
| `creer_virement(id_confirmation, compte, beneficiaire, montant, motif, delai_jours)` | Crée un virement qui part après son délai                                 | Propriétaire par `auth.uid()`, ami checké, solde moins les virements en attente, délai de 1 à 30, puis confirmation par passkey `envoyer-virement` sur ces détails | T14   |
| `annuler_virement(id_virement)`                                  | Annule un virement et remet sa demande d'argent en attente                                    | Propriétaire par `auth.uid()`, délai pas écoulé ou accord de l'ange gardien attendu                | T14   |
| `executer_virements_echus()`                                     | Exécute les virements et les retraits de coffre échus de tous les clients, et annule les virements restés sans accord | Délai écoulé, accord de l'ange gardien donné s'il était demandé                    | T14   |
| `transferer_entre_comptes(source, destination, montant)`         | Transfère de l'argent entre deux comptes du client, sans délai                                | Propriétaire des deux comptes par `auth.uid()`, montant positif, solde, jamais un coffre comme source, jamais entre un compte factice et un vrai | T14   |
| `virements_entrants()`                                           | Liste les virements en attente vers le client, rien en détresse                               | Bénéficiaire par `auth.uid()`                                                                      | T14   |
| `payer_demande(id_confirmation, id_demande, compte)`             | Paie une demande d'argent par un virement à délai court                                       | Destinataire et propriétaire du compte par `auth.uid()`, demande en attente, solde, puis confirmation par passkey `payer-demande` sur la demande et le compte | T14   |
| `refuser_demande(id_demande)`                                    | Refuse une demande d'argent                                                                   | Destinataire par `auth.uid()`, demande en attente                                                  | T14   |
| `creer_demande_argent_vers(id_confirmation, destinataire, montant, motif, compte)` | Crée une demande signée et range le compte qui recevra l'argent           | Propriétaire du compte par `auth.uid()`, puis les vérifications de `creer_demande_argent`          | T14   |
| `creer_carte()`                                                  | Donne une carte à chaque nouveau compte chèques                                               | Appelée seulement par le déclencheur `carte_compte_cheque`                                         | T29   |
| `bloquer_carte(id_carte)`                                        | Bloque une carte tout de suite                                                                | Propriétaire par `auth.uid()`, sans passkey                                                        | T29   |
| `debloquer_carte(id_carte, id_confirmation)`                     | Débloque une carte                                                                            | Confirmation par passkey `debloquer-carte`, propriétaire par `auth.uid()`                          | T29   |
| `numero_carte_valide(numero)`                                    | Vérifie 16 chiffres et le contrôle de Luhn                                                    | Aucune, fonction de calcul utilisée par une contrainte                                             | T29   |
| `generer_numero_carte()`                                         | Tire un numéro de carte qui commence par 4 et passe Luhn                                      | Réservée aux autres fonctions SQL                                                                  | T29   |
| `ajouter_carte(id_confirmation, compte, couleur, surnom)`        | Ajoute une carte sur un compte du client                                                      | Confirmation par passkey `ajouter-carte`, propriétaire par `auth.uid()`                            | T29   |
| `personnaliser_carte(id_carte, compte, couleur, surnom)`         | Change le compte débité, la couleur et le surnom                                              | Propriétaire de la carte et du compte par `auth.uid()`                                             | T29   |
| `supprimer_carte(id_carte)`                                      | Supprime une carte                                                                            | Propriétaire par `auth.uid()`, sans passkey                                                        | T29   |
| `demander_accord_ange()`                                         | Met un nouveau virement en attente d'accord s'il atteint le seuil                             | Appelée seulement par le déclencheur `accord_ange`                                                 | T32   |
| `choisir_ange_gardien(id_confirmation, ange, seuil)`             | Choisit l'ange gardien ou baisse le seuil                                                     | Confirmation par passkey `choisir-ange-gardien`, ami checké, seuil positif et seulement à la baisse | T32   |
| `retirer_ange_gardien()`                                         | Programme la fin de la protection                                                             | Propriétaire par `auth.uid()`, protection active                                                   | T32   |
| `virements_a_approuver()`                                        | Liste les virements qui attendent l'accord de l'ange gardien connecté, rien en détresse       | Ange gardien par `auth.uid()`                                                                      | T32   |
| `approuver_virement(id_virement, id_confirmation)`               | Approuve un virement de la personne protégée                                                  | Confirmation par passkey `approuver-virement`, ange gardien par `auth.uid()`                       | T32   |
| `refuser_virement(id_virement)`                                  | Refuse et annule le virement, et remet sa demande d'argent en attente                         | Ange gardien par `auth.uid()`, sans passkey                                                        | T32   |
| `creer_coffre(nom)`                                              | Crée un coffre                                                                                | Nom de 1 à 30 caractères, 5 coffres au plus par client                                             | T16   |
| `refuser_sortie_coffre()`                                        | Refuse un virement dont le compte débité est un coffre                                        | Appelée seulement par le déclencheur `sortie_coffre`                                               | T16   |
| `refuser_carte_coffre()` | Refuse une carte dont le compte débité est un coffre | Appelée seulement par le déclencheur `carte_coffre`, à l'ajout et au changement de compte | T16 |
| `demander_retrait_coffre(id_confirmation, coffre, montant)`      | Demande un retrait, qui s'ouvre après son délai                                               | Propriétaire par `auth.uid()`, au moins 0,01 $, solde moins les retraits en attente, puis confirmation par passkey `ouvrir-coffre` sur le coffre et le montant | T16   |
| `annuler_retrait_coffre(id_retrait)`                             | Annule un retrait pendant son délai                                                           | Propriétaire par `auth.uid()`, retrait en attente et délai pas écoulé, sans passkey                | T16   |
| `en_detresse()` | Dit si la session courante est en détresse | Session par `auth.jwt()`, appelée par les règles de lecture | T17 |
| `activer_code_detresse(id_confirmation, code_habituel, code_detresse)` | Enregistre les empreintes des deux codes et crée le compte factice s'il n'existe pas | Confirmation par passkey `code-detresse` sans les codes, deux codes de 6 chiffres différents | T17 |
| `desactiver_code_detresse(id_confirmation)` | Retire les codes, le compte factice et les sessions, garde l'historique | Confirmation par passkey `code-detresse` | T17 |
| `code_demande()` | Dit si le site doit demander le code, quel que soit le mode | Propriétaire par `auth.uid()` | T17 |
| `ouvrir_avec_code(code)` | Met la session en mode normal ou en détresse, avec la même réponse | Propriétaire par `auth.uid()`, 5 codes faux bloquent 15 minutes | T17 |
| `refuser_creation_detresse()` | Refuse un compte ou une carte créé en détresse, et une carte qui y change de compte | Appelée seulement par les déclencheurs `compte_detresse` et `carte_detresse` | T17 |
| `refuser_virement_factice()` | Refuse un virement depuis un compte factice | Appelée seulement par le déclencheur `virement_factice` | T17 |
| `refuser_passkey_apres_detresse()` | Refuse une nouvelle passkey pendant 24 heures après une ouverture en détresse | Appelée seulement par le déclencheur `passkey_apres_detresse` | T17 |
| `mes_dettes()` | Liste les dépenses du client avec leur état, calculé avec leur virement, rien en détresse | Créancier ou débiteur par `auth.uid()` | T21 |
| `inscrire_dette(debiteur, montant, motif)` | Propose une dépense à un ami, qui doit encore la valider | Ami checké, jamais soi-même, de 0,01 $ à 1 000 $, motif de 1 à 100 caractères, refusée en détresse | T21 |
| `valider_dette(id_confirmation, id_dette)` | Valide une dépense proposée | Débiteur par `auth.uid()`, dépense proposée, puis confirmation par passkey `valider-dette` sur la dépense et le montant, refusée en détresse | T21 |
| `refuser_dette(id_dette)` | Refuse une dépense proposée | Débiteur par `auth.uid()`, dépense proposée, sans passkey, refusée en détresse | T21 |
| `regler_quittes(id_confirmation, ami, compte)` | Règle par un virement la différence des dépenses validées avec un ami | Différence due par `auth.uid()`, puis toutes les vérifications de `creer_virement()` avec ce montant, le motif Quittes et un délai de 1 jour | T21 |

## Délais et plafonds

La valeur prévue est celle d'une vraie banque, écrite dans les migrations, la fonction Edge et la fiche d'analyse.

| Règle                                | Valeur prévue                                   | Valeur dans le site                                    | Où elle est appliquée                                                                  |
| ------------------------------------ | ----------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| Défi WebAuthn                        | 180 secondes, usage unique                      | 180 secondes, usage unique                             | Fonction Edge `passkeys`, constante `DUREE_DEFI` et table `defis`                      |
| Confirmation par passkey             | 2 minutes, une seule opération, usage unique    | 2 minutes, une seule opération, usage unique           | Fonction Edge, constante `DUREE_CONFIRMATION`, puis `utiliser_confirmation()`          |
| Code Check                           | 2 minutes, usage unique                         | 2 minutes, usage unique                                | `creer_code_check()` et `valider_code_check()`                                         |
| Délai d'un virement                  | De 1 à 30 jours                                 | De 1 à 30 minutes, la page propose 1, 3 ou 7 jours     | `creer_virement()` et liste de la page Virements                                       |
| Paiement d'une demande               | 6 heures                                        | 15 secondes                                            | `payer_demande()`                                                                      |
| Montant d'une demande                | De 0,01 $ à 1 000 $                             | De 0,01 $ à 1 000 $                                    | Contrainte de `demandes_argent.montant_cents` et formulaire de la page Amis            |
| Motif d'une demande                  | De 1 à 100 caractères                           | De 1 à 100 caractères                                  | Contrainte de `demandes_argent.motif` et formulaire de la page Amis                    |
| Motif d'un virement                  | 140 caractères au plus                          | 140 caractères au plus                                 | Contrainte de `virements.motif` et formulaire de la page Virements                     |
| Solde d'un virement                  | Montant au plus égal au solde moins les virements en attente | Même règle                                | `creer_virement()`, `payer_demande()` et `transferer_entre_comptes()`                  |
| Appel simulé                         | 5 minutes                                       | 5 minutes                                              | `simuler_appel_banque()`                                                               |
| Seuil de l'ange gardien              | Plus que 0 $, seulement à la baisse tant que la protection est active | 500 $ proposé par défaut, même règle | `choisir_ange_gardien()`, puis `demander_accord_ange()` à partir du seuil              |
| Retrait de l'ange gardien            | 3 jours                                         | 3 minutes                                              | `retirer_ange_gardien()`                                                               |
| Annulation sans réponse de l'ange    | 7 jours                                         | 7 minutes                                              | `executer_virements_echus()`                                                           |
| Retrait d'un coffre                  | 3 jours                                         | 3 minutes                                              | `demander_retrait_coffre()`, puis `executer_virements_echus()`                         |
| Montant d'un retrait                 | De 0,01 $ au solde du coffre moins ses retraits en attente | Même règle                                  | `demander_retrait_coffre()`                                                            |
| Coffres par client                   | 5 au plus, nom de 1 à 30 caractères             | Même règle                                             | `creer_coffre()` et formulaire de la page Coffres                                      |
| Expiration d'une carte               | 4 ans                                           | 4 ans                                                  | Valeur par défaut de `cartes.date_expiration`                                          |
| Surnom d'une carte                   | De 1 à 30 caractères                            | De 1 à 30 caractères                                   | Contrainte de `cartes.surnom` et formulaire de la page Cartes                          |
| Montant et motif d'une dépense       | De 0,01 $ à 1 000 $, de 1 à 100 caractères      | Même règle                                             | Contraintes de `dettes`, `inscrire_dette()` et formulaire de la page Quittes           |
| Règlement de Quittes                 | 1 jour                                          | 1 minute                                               | `regler_quittes()`, qui appelle `creer_virement()`                                     |
| Code habituel et code de détresse    | 6 chiffres, différents                          | Même règle                                             | `activer_code_detresse()` et formulaire de la page Sécurité                            |
| Codes faux                           | 5, puis 15 minutes de blocage                   | Même règle                                             | `ouvrir_avec_code()`                                                                   |
| Passkey après une ouverture en détresse | Aucune pendant 24 heures                     | Même règle                                             | Déclencheur `passkey_apres_detresse`                                                   |
| Alerte d'ouverture en détresse       | 7 derniers jours                                | Même règle                                             | Accueil                                                                                |
| Longueur du prénom et du nom         | De 1 à 50 caractères chacun                     | De 1 à 50 caractères chacun                            | Contraintes de `clients`, fonction Edge à l'inscription et formulaire d'inscription    |

La bêta tourne toujours en temps de démonstration, une minute pour un jour, et les virements utilisent cette règle directement dans la base. `creer_virement()` calcule la date d'exécution avec `now() + delai_jours * interval '1 minute'`, et le bandeau de l'espace client le rappelle sur chaque page. Les délais de 6 heures, de 3 jours et de 7 jours, dont l'ouverture d'un coffre, suivent la même échelle. Le défi WebAuthn, la confirmation, le code Check, l'appel simulé et l'expiration des cartes gardent leur durée réelle.

## Données de démonstration

L'inscription passe par la fonction Edge, qui crée le compte Supabase Auth puis la fiche `clients`. Deux déclencheurs remplissent ensuite le reste.

- `donnees_demo` ouvre un compte chèques et un compte épargne.
- Le compte chèques reçoit 17 opérations sur les 30 derniers jours, dont deux paies, le loyer, l'épicerie et les factures, pour un solde de 2 445,37 $.
- Le compte épargne reçoit 3 opérations, pour un solde de 5 068,12 $.
- Les dates sont calculées à partir du jour de l'inscription, l'historique paraît donc toujours récent.
- `carte_compte_cheque` crée une carte sur le compte chèques, couleur `cobalt`, non bloquée, avec un numéro qui passe Luhn, un CVV au hasard et une expiration dans 4 ans.

Le nouveau client n'a ni ami, ni virement, ni demande, ni code de récupération, ni ange gardien.

## Recréer la base

Sur un nouveau projet Supabase, on exécute les migrations de `supabase/migrations` dans l'ordre de leur nom.

1. `20261129000000_schema.sql`
2. `20261129000100_donnees_demo.sql`
3. `20261130000000_courriel_existe.sql`
4. `20261204000000_confirmations.sql`
5. `20261205000000_check.sql`
6. `20261205010000_demandes_argent.sql`
7. `20261205020000_securite_passkeys.sql`
8. `20261205030000_recuperation.sql`
9. `20261205040000_appels_banque.sql`
10. `20261206000000_virements.sql`
11. `20261207000000_transferts.sql`
12. `20261207010000_virements_entrants.sql`
13. `20261209000000_paiement_demandes.sql`
14. `20261209010000_compte_demande.sql`
15. `20261210000000_cartes.sql`
16. `20261210010000_cartes_personnalisees.sql`
17. `20261210020000_supprimer_carte.sql`
18. `20261210030000_cvv.sql`
19. `20261211000000_ange_gardien.sql`
20. `20261219000000_confirmation_virements.sql`
21. `20261219010000_coffre.sql`
22. `20261219020000_code_detresse.sql`
23. `20261220000000_quittes.sql`

On déploie ensuite la fonction Edge `supabase/functions/passkeys` avec le secret `SITES_AUTORISES`, qui liste les adresses du site.

> [!WARNING]
> Ces migrations sont déjà appliquées sur le projet Supabase du site. Il ne faut pas les rejouer sur ce projet, elles échoueraient dès la première table qui existe déjà. Pour modifier le SQL, on ajoute une nouvelle migration.

## Vérification

Les tests de bout en bout tournent sur le site en ligne avec `npm run test:e2e`. Ils ouvrent de vrais comptes de test et ne tournent donc pas dans la CI.

- [`tests/rls.spec.ts`](../../tests/rls.spec.ts) vérifie qu'un client ne lit ni ne modifie les données d'un autre, table par table.
- [`tests/regles.spec.ts`](../../tests/regles.spec.ts) vérifie les règles principales des fonctions SQL. Un virement vers un non-ami est refusé, comme un délai de 0 ou de 31 jours et un montant plus gros que le solde. Une demande de plus de 1 000 $ est refusée, et une confirmation par passkey ne sert qu'une fois.
- [`tests/coffre.spec.ts`](../../tests/coffre.spec.ts) range de l'argent dans un coffre, demande un retrait avec la passkey, l'annule, puis attend qu'un autre s'ouvre. Il vérifie que l'argent d'un coffre ne sort ni par un transfert, ni par un virement, ni par une demande payée, qu'un retrait demande la passkey et tient dans le solde, qu'un autre client ne lit ni n'annule ces retraits, et qu'un client ne crée un coffre que par la fonction, 5 au plus.
- [`tests/detresse.spec.ts`](../../tests/detresse.spec.ts) active le code de détresse avec la passkey, puis vérifie que le code habituel ouvre le vrai compte et le code de détresse un faux compte à 37,12 $, sans aucune donnée réelle, même par une lecture directe. En détresse, un Check, un virement et la création d'un coffre échouent avec un message banal. De retour avec le code habituel, l'accueil signale l'ouverture en détresse. Il vérifie aussi qu'aucune passkey ne s'ajoute pendant 24 heures, que 5 codes faux bloquent l'ouverture et qu'un autre client ne lit ni les codes ni l'historique.
- [`tests/quittes.spec.ts`](../../tests/quittes.spec.ts) suit deux amis checkés qui notent leurs dépenses. Chacun valide ce qu'il doit avec sa passkey, la différence se règle par un virement, et les dépenses redeviennent dues si ce virement est annulé. Il vérifie qu'une validation demande la passkey du débiteur, qu'un règlement ne vaut que pour le montant dû, qu'une dépense ne s'inscrit ni envers un non-ami, ni envers soi-même, ni au-dessus de 1 000 $, qu'un autre client ne lit rien et que rien n'est visible ni possible en détresse.
- [`tests/virements.spec.ts`](../../tests/virements.spec.ts) suit deux clients checkés. Un virement confirmé par passkey s'annule puis un autre part après son délai, une demande se paie avec la passkey et une autre se refuse. Un appel direct sans confirmation est refusé, une confirmation pour 12,34 $ ne permet pas d'envoyer 1 000 $, un client ne peut pas annuler le virement d'un autre et un virement parti ne s'annule plus.
