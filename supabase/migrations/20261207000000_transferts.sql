-- Transferts entre ses propres comptes, par exemple du compte chèques vers l'épargne
-- L'argent ne quitte pas le client, aucun fraudeur ne peut le recevoir :
-- le transfert est donc immédiat, sans délai de sécurité.
-- Il devient deux opérations, une sortie sur un compte et une entrée sur l'autre.
create function public.transferer_entre_comptes(
    compte_source uuid,
    compte_destination uuid,
    montant bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    disponible bigint;
begin
    if montant is null or montant <= 0 then
        raise exception 'Le montant doit être positif.';
    end if;

    if compte_source = compte_destination then
        raise exception 'Choisissez deux comptes différents.';
    end if;

    if (select count(*) from public.comptes
        where id in (compte_source, compte_destination) and client_id = auth.uid()) <> 2 then
        raise exception 'Compte introuvable.';
    end if;

    -- « for update » verrouille le compte source, comme dans creer_virement().
    perform 1 from public.comptes where id = compte_source for update;

    -- Disponible = solde moins les virements en attente, comme dans creer_virement().
    select coalesce((select sum(montant_cents) from public.operations where compte_id = compte_source), 0)
         - coalesce((select sum(montant_cents) from public.virements
                     where compte_id = compte_source and statut = 'en_attente'), 0)
      into disponible;
    if montant > disponible then
        raise exception 'Solde insuffisant.';
    end if;

    insert into public.operations (compte_id, libelle, montant_cents, categorie)
    select compte_source, 'Transfert vers ' || nom, -montant, 'Transfert'
    from public.comptes where id = compte_destination;

    insert into public.operations (compte_id, libelle, montant_cents, categorie)
    select compte_destination, 'Transfert depuis ' || nom, montant, 'Transfert'
    from public.comptes where id = compte_source;
end;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.transferer_entre_comptes(uuid, uuid, bigint) from public, anon;
grant execute on function public.transferer_entre_comptes(uuid, uuid, bigint) to authenticated;
