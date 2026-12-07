-- Virements avec délai de sécurité annulable
-- Arnaque visée, un faux conseiller presse le client de virer son argent tout de suite.
-- Chez Noclone, un virement part seulement après un délai, et seulement vers un ami checké.
-- Pendant ce délai, le client voit le compte à rebours et peut annuler.
-- L'argent ne quitte le compte qu'à l'exécution, il est seulement réservé en attendant.

-- 1. Virements d'un client
-- Montant en cents, toujours positif, il est retiré du compte à l'exécution
-- et versé sur le compte chèques du bénéficiaire.
create table public.virements (
    id              uuid        primary key default gen_random_uuid(),
    compte_id       uuid        not null references public.comptes (id) on delete cascade,
    beneficiaire_id uuid        not null references public.clients (id) on delete cascade,
    montant_cents   bigint      not null check (montant_cents > 0),
    motif           text        not null default '' check (char_length(motif) <= 140),
    statut          text        not null default 'en_attente'
                                check (statut in ('en_attente', 'execute', 'annule')),
    date_creation   timestamptz not null default now(),
    date_execution  timestamptz not null
);
create index virements_compte_id_idx on public.virements (compte_id);

-- Row Level Security
-- Un client lit seulement les virements de ses comptes.
-- Aucune règle d'écriture, tout passe par les fonctions plus bas.
alter table public.virements enable row level security;

create policy "Un client lit les virements de ses comptes"
    on public.virements for select to authenticated
    using (compte_id in (select id from public.comptes where client_id = (select auth.uid())));

-- 2. Créer un virement
-- Le bénéficiaire doit être un ami checké : un fraudeur inconnu ne peut rien recevoir.
-- Le compte doit appartenir au client connecté, et le solde, moins les virements déjà
-- en attente, doit couvrir le montant. Renvoie l'identifiant du virement.
-- Le client choisit le délai, de 1 à 30 jours. Le minimum est imposé ici et non dans la page :
-- un fraudeur qui pousse à « envoyer tout de suite » ne peut pas descendre sous 1 jour.
-- Démonstration, 1 minute = 1 jour : un délai de 3 jours dure donc 3 minutes.
create function public.creer_virement(
    compte uuid,
    beneficiaire_virement uuid,
    montant bigint,
    motif_virement text default '',
    delai_jours int default 1
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    disponible bigint;
    nouveau    uuid;
begin
    -- « for update » verrouille le compte : deux virements simultanés ne peuvent pas
    -- dépenser le même argent.
    perform 1 from public.comptes where id = compte and client_id = auth.uid() for update;
    if not found then
        raise exception 'Compte introuvable.';
    end if;

    if not exists (
        select 1 from public.amis
        where client_id = auth.uid() and ami_id = beneficiaire_virement
    ) then
        raise exception 'Vous ne pouvez faire un virement qu''à un ami checké.';
    end if;

    select coalesce((select sum(montant_cents) from public.operations where compte_id = compte), 0)
         - coalesce((select sum(montant_cents) from public.virements
                     where compte_id = compte and statut = 'en_attente'), 0)
      into disponible;
    if montant > disponible then
        raise exception 'Solde insuffisant.';
    end if;

    if delai_jours is null or delai_jours not between 1 and 30 then
        raise exception 'Le délai doit être compris entre 1 et 30 jours.';
    end if;

    insert into public.virements (compte_id, beneficiaire_id, montant_cents, motif, date_execution)
    values (compte, beneficiaire_virement, montant, motif_virement, now() + delai_jours * interval '1 minute')
    returning id into nouveau;

    return nouveau;
end;
$$;

-- 3. Annuler un virement pendant son délai
-- Annuler protège le client, aucune passkey n'est donc demandée.
-- Une fois le délai écoulé, il est trop tard, même si le virement n'est pas encore exécuté.
create function public.annuler_virement(id_virement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.virements
    set statut = 'annule'
    where id = id_virement
      and statut = 'en_attente'
      and date_execution > now()
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Ce virement ne peut plus être annulé.';
    end if;
end;
$$;

-- 4. Exécuter les virements dont le délai est écoulé
-- Pas de tâche planifiée : la page des virements appelle cette fonction à chaque ouverture.
-- Elle exécute tous les virements échus, pas seulement ceux du client connecté, pour que
-- le bénéficiaire soit payé même si l'auteur ne revient pas sur le site.
-- Chaque virement devient deux opérations datées de la fin du délai : une sortie chez
-- l'auteur, une entrée sur le compte chèques du bénéficiaire.
create function public.executer_virements_echus()
returns void
language sql
security definer
set search_path = ''
as $$
    with echus as (
        update public.virements
        set statut = 'execute'
        where statut = 'en_attente'
          and date_execution <= now()
        returning compte_id, beneficiaire_id, montant_cents, date_execution
    ),
    sorties as (
        insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
        select e.compte_id, 'Virement à ' || b.prenom || ' ' || b.nom, -e.montant_cents,
               'Virement', e.date_execution
        from echus e
        join public.clients b on b.id = e.beneficiaire_id
    )
    insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
    select (select id from public.comptes
            where client_id = e.beneficiaire_id and type = 'cheque'
            order by date_creation limit 1),
           'Virement de ' || a.prenom || ' ' || a.nom, e.montant_cents,
           'Virement', e.date_execution
    from echus e
    join public.comptes c on c.id = e.compte_id
    join public.clients a on a.id = c.client_id;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.creer_virement(uuid, uuid, bigint, text, int) from public, anon;
grant execute on function public.creer_virement(uuid, uuid, bigint, text, int) to authenticated;
revoke execute on function public.annuler_virement(uuid) from public, anon;
grant execute on function public.annuler_virement(uuid) to authenticated;
revoke execute on function public.executer_virements_echus() from public, anon;
grant execute on function public.executer_virements_echus() to authenticated;
