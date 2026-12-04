-- Schéma de base de Noclone
-- Crée les tables de l'authentification par passkeys, les clients, leurs passkeys
-- et les défis WebAuthn en attente.
-- Les comptes bancaires et leurs opérations sont créés par la migration suivante (données de démonstration).
-- Le courriel et les sessions sont gérés par Supabase Auth, dans la table auth.users.

-- 1. Fiche d'identité d'un client, une seule par compte Supabase Auth
-- L'identifiant est celui du compte dans auth.users. Supprimer le compte supprime la fiche.
create table public.clients (
    id             uuid        primary key references auth.users (id) on delete cascade,
    prenom         text        not null check (char_length(prenom) between 1 and 50),
    nom            text        not null check (char_length(nom) between 1 and 50),
    date_creation  timestamptz not null default now()
);

-- 2. Passkeys enregistrées par un client (téléphone, ordinateur, clé USB)
-- identifiant_webauthn est un identifiant aléatoire remis à l'appareil, jamais le courriel.
-- identifiant_passkey est choisi par l'appareil et sert à retrouver la passkey à la connexion.
-- Seule la clé publique est stockée, la clé privée ne quitte jamais l'appareil.
-- Un compteur de signatures qui recule signale une passkey possiblement clonée.
create table public.passkeys (
    id                         bigint      generated always as identity primary key,
    client_id                  uuid        not null references public.clients (id) on delete cascade,
    identifiant_webauthn       text        not null,
    identifiant_passkey        text        not null unique,
    cle_publique               text        not null,
    compteur_signatures        bigint      not null default 0 check (compteur_signatures >= 0),
    transports                 text[]      not null default '{}',
    date_creation              timestamptz not null default now(),
    date_derniere_utilisation  timestamptz
);
create index passkeys_client_id_idx on public.passkeys (client_id);

-- 3. Défis WebAuthn en attente
-- Une fonction Edge ne garde rien en mémoire entre deux appels, le défi envoyé à l'appareil
-- est donc stocké ici. Il est supprimé dès qu'il est utilisé, ce qui empêche de rejouer
-- une ancienne réponse, et refusé après sa date d'expiration.
create table public.defis (
    id               uuid        primary key default gen_random_uuid(),
    type             text        not null check (type in ('inscription', 'connexion')),
    valeur           text        not null,
    domaine          text        not null,
    donnees          jsonb       not null default '{}',
    date_expiration  timestamptz not null
);

-- Row Level Security
-- Un client connecté lit seulement sa propre fiche et ses propres passkeys.
-- Aucune règle d'écriture, donc rien ne peut être modifié depuis le navigateur.
-- La table defis n'a aucune règle, seule la fonction Edge (clé secrète) y accède.
alter table public.clients  enable row level security;
alter table public.passkeys enable row level security;
alter table public.defis    enable row level security;

create policy "Un client lit sa propre fiche"
    on public.clients for select to authenticated
    using ((select auth.uid()) = id);

create policy "Un client lit ses propres passkeys"
    on public.passkeys for select to authenticated
    using ((select auth.uid()) = client_id);
