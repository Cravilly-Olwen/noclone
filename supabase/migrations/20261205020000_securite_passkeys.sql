-- Page Sécurité, gestion des passkeys (T31)
--
-- Pourquoi plusieurs passkeys ?
-- Une passkey ne peut pas être copiée. Le client en ajoute donc une sur un deuxième appareil
-- (téléphone, clé USB) et supprime celle d'un appareil perdu.
--
-- Contenu
--   1. Nouveau type de défi « ajout », utilisé par la fonction Edge pour ajouter une passkey
--   2. supprimer_passkey()   suppression d'une passkey précise
--
-- Sécurité
-- Ajouter ou supprimer demande une confirmation avec une passkey existante. Un pirate qui
-- aurait volé la session ne peut donc ni ajouter la sienne, ni retirer celles du client.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Nouveau type de défi, pour l'ajout d'une passkey à un compte existant
alter table public.defis drop constraint defis_type_check;
alter table public.defis add constraint defis_type_check
    check (type in ('inscription', 'connexion', 'confirmation', 'ajout'));

-- 2. Supprimer une de ses passkeys, après une confirmation par passkey
-- La confirmation porte sur cette passkey précise (opération supprimer-passkey).
-- La dernière passkey ne peut pas être supprimée, sinon le client ne pourrait plus se connecter.
create function public.supprimer_passkey(id_confirmation uuid, id_passkey bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'supprimer-passkey',
        jsonb_build_object('passkey', id_passkey)
    ) then
        raise exception 'Confirmation par passkey requise.';
    end if;

    if (select count(*) from public.passkeys where client_id = auth.uid()) <= 1 then
        raise exception 'Impossible de supprimer votre dernière passkey. Ajoutez-en une autre d''abord.';
    end if;

    delete from public.passkeys
    where id = id_passkey and client_id = auth.uid();

    if not found then
        raise exception 'Passkey introuvable.';
    end if;
end;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.supprimer_passkey(uuid, bigint) from public, anon;
grant execute on function public.supprimer_passkey(uuid, bigint) to authenticated;
