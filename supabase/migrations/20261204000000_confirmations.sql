-- Confirmation des opérations sensibles par passkey (T15)
--
-- Pourquoi des confirmations ?
-- Une session volée ne doit pas suffire pour une opération sensible (ouvrir le coffre,
-- annuler un délai, signer une demande d'argent). Le client signe d'abord un défi avec sa passkey,
-- la fonction Edge vérifie la signature et enregistre ici une confirmation valable deux minutes,
-- pour cette opération seulement.
--
-- Contenu
--   1. Nouveau type de défi « confirmation »
--   2. confirmations              confirmations obtenues et pas encore utilisées
--   3. utiliser_confirmation()    à appeler par chaque fonction SQL d'opération sensible
--
-- Sécurité
-- Sans utiliser_confirmation(), l'opération est impossible, même en contournant le site.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Nouveau type de défi
alter table public.defis drop constraint defis_type_check;
alter table public.defis add constraint defis_type_check
    check (type in ('inscription', 'connexion', 'confirmation'));

-- 2. Confirmations obtenues et pas encore utilisées
-- operation est un nom court en minuscules, par exemple ouvrir-coffre ou annuler-delai.
create table public.confirmations (
    id               uuid        primary key default gen_random_uuid(),
    client_id        uuid        not null references public.clients (id) on delete cascade,
    operation        text        not null check (operation ~ '^[a-z-]{1,50}$'),
    date_expiration  timestamptz not null
);
create index confirmations_client_id_idx on public.confirmations (client_id);

-- Row Level Security sans aucune règle
-- Seule la fonction Edge (clé secrète) crée les confirmations, personne ne les lit depuis le site.
alter table public.confirmations enable row level security;

-- 3. Utilisation d'une confirmation
-- Renvoie vrai si la confirmation existe, appartient au client connecté, concerne bien
-- cette opération et n'a pas expiré. Elle est supprimée dans la même requête,
-- elle ne peut donc servir qu'une seule fois.
-- « security definer » lui permet de lire la table malgré le RLS.
-- « search_path » vide empêche de la détourner vers d'autres tables.
create function public.utiliser_confirmation(id_confirmation uuid, nom_operation text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.confirmations
    where id = id_confirmation
      and client_id = auth.uid()
      and operation = nom_operation
      and date_expiration > now();
    return found;
end;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.utiliser_confirmation(uuid, text) from public, anon;
grant execute on function public.utiliser_confirmation(uuid, text) to authenticated;
