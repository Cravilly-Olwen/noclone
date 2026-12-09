-- Compte sur lequel arrive le paiement d'une demande d'argent
-- L'auteur d'une demande choisit lequel de ses comptes recevra l'argent (chèques, épargne...).
-- Ce choix reste privé : il est rangé dans une table à part, que personne ne lit depuis
-- le site. Le destinataire, qui peut lire la demande, ne voit donc pas le compte visé.

-- 1. Compte choisi pour chaque demande
-- Sans ligne ici (anciennes demandes, compte supprimé), l'argent arrive sur le compte chèques.
create table public.comptes_demandes (
    demande_id  uuid primary key references public.demandes_argent (id) on delete cascade,
    compte_id   uuid not null    references public.comptes (id) on delete cascade
);

-- Row Level Security sans aucune règle : seules les fonctions plus bas y accèdent.
alter table public.comptes_demandes enable row level security;

-- 2. Créer une demande d'argent vers un de ses comptes
-- Appelle creer_demande_argent() (signature par passkey, ami checké), puis range le compte,
-- dans la même transaction : la demande n'existe jamais sans son compte.
create function public.creer_demande_argent_vers(
    id_confirmation uuid,
    destinataire uuid,
    montant bigint,
    motif_demande text,
    compte uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    nouvelle uuid;
begin
    if not exists (select 1 from public.comptes where id = compte and client_id = auth.uid()) then
        raise exception 'Compte introuvable.';
    end if;

    nouvelle := public.creer_demande_argent(id_confirmation, destinataire, montant, motif_demande);
    insert into public.comptes_demandes (demande_id, compte_id) values (nouvelle, compte);
    return nouvelle;
end;
$$;

revoke execute on function public.creer_demande_argent_vers(uuid, uuid, bigint, text, uuid) from public, anon;
grant execute on function public.creer_demande_argent_vers(uuid, uuid, bigint, text, uuid) to authenticated;

-- 3. Exécution des virements : le paiement d'une demande arrive sur le compte choisi
-- Même fonction qu'avant (20261206000000_virements.sql). Seul le compte d'arrivée change :
-- le compte choisi pour la demande s'il y en a un, sinon le compte chèques du bénéficiaire.
create or replace function public.executer_virements_echus()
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
        returning compte_id, beneficiaire_id, montant_cents, date_execution, demande_id
    ),
    sorties as (
        insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
        select e.compte_id, 'Virement à ' || b.prenom || ' ' || b.nom, -e.montant_cents,
               'Virement', e.date_execution
        from echus e
        join public.clients b on b.id = e.beneficiaire_id
    )
    insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
    select coalesce(
               (select compte_id from public.comptes_demandes where demande_id = e.demande_id),
               (select id from public.comptes
                where client_id = e.beneficiaire_id and type = 'cheque'
                order by date_creation limit 1)
           ),
           'Virement de ' || a.prenom || ' ' || a.nom, e.montant_cents,
           'Virement', e.date_execution
    from echus e
    join public.comptes c on c.id = e.compte_id
    join public.clients a on a.id = c.client_id;
$$;
