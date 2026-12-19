-- Coffre à retardement pour l'épargne (T16)
--
-- Pourquoi un coffre ?
-- Un pirate qui prend le compte d'un client veut le vider avant qu'il ne remarque quoi que ce soit.
-- L'argent rangé dans un coffre est séparé du compte courant et n'en sort qu'après un délai.
-- Le client est prévenu dès la demande de retrait et peut l'annuler pendant tout ce délai.
--
-- Contenu
--   1. comptes.type accepte "coffre", et un client ne crée jamais de compte directement
--   2. retraits_coffre               demandes de retrait, lisibles par le propriétaire du coffre
--   3. creer_coffre()                crée un coffre, 5 au plus par client
--   4. transferer_entre_comptes()    un coffre reste une destination mais n'est jamais une source
--   5. sortie_coffre                 déclencheur qui refuse un virement depuis un coffre
--      carte_coffre                  déclencheur qui refuse une carte sur un coffre
--   6. demander_retrait_coffre()     demande signée par passkey, opération "ouvrir-coffre"
--   7. annuler_retrait_coffre()      annulation sans passkey pendant le délai
--   8. executer_virements_echus()    exécute aussi les retraits échus
--
-- Règles
--   - Un retrait s'ouvre après 3 jours. Démonstration, une minute vaut un jour, soit 3 minutes.
--   - L'argent arrive sur le compte chèques du client.
--   - Annuler protège le client, aucune passkey n'est donc demandée.
--
-- Pour changer le SQL, créer une nouvelle migration.

-- 1. Le type coffre
alter table public.comptes drop constraint comptes_type_check;
alter table public.comptes add constraint comptes_type_check
    check (type in ('cheque', 'epargne', 'coffre'));

-- Un client ne crée un compte que par les fonctions SQL, jamais directement
-- Cette règle vient de la branche dashboard, jamais fusionnée, et a pu être appliquée à la main
drop policy if exists "Un client ouvre ses propres comptes" on public.comptes;
-- Cette règle a été ajoutée à la main sur la base en ligne et n'est dans aucune migration
drop policy if exists "Un client peut s'ouvrir des comptes" on public.comptes;

-- 2. Demandes de retrait d'un coffre
-- Montant en cents, toujours positif. appareil garde l'en-tête user-agent de la demande,
-- pour montrer au client depuis quel appareil elle a été faite.
create table public.retraits_coffre (
    id              uuid        primary key default gen_random_uuid(),
    coffre_id       uuid        not null references public.comptes (id) on delete cascade,
    montant_cents   bigint      not null check (montant_cents > 0),
    statut          text        not null default 'en_attente'
                                check (statut in ('en_attente', 'execute', 'annule')),
    date_demande    timestamptz not null default now(),
    date_ouverture  timestamptz not null,
    appareil        text        not null default '' check (char_length(appareil) <= 300)
);
create index retraits_coffre_coffre_id_idx on public.retraits_coffre (coffre_id);

-- Row Level Security
-- Un client lit seulement les retraits de ses coffres.
-- Aucune règle d'écriture, tout passe par les fonctions plus bas.
alter table public.retraits_coffre enable row level security;

create policy "Un client lit les retraits de ses coffres"
    on public.retraits_coffre for select to authenticated
    using (coffre_id in (select id from public.comptes where client_id = (select auth.uid())));

-- 3. Créer un coffre
-- Le nom compte de 1 à 30 caractères, et un client a 5 coffres au plus. Renvoie l'identifiant du coffre.
create function public.creer_coffre(nom_coffre text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    nom_propre text := btrim(coalesce(nom_coffre, ''));
    nouveau    uuid;
begin
    if char_length(nom_propre) not between 1 and 30 then
        raise exception 'Le nom du coffre doit compter de 1 à 30 caractères.';
    end if;

    -- "for update" sur la fiche du client empêche deux créations simultanées de dépasser 5
    perform 1 from public.clients where id = auth.uid() for update;
    if not found then
        raise exception 'Client introuvable.';
    end if;
    if (select count(*) from public.comptes where client_id = auth.uid() and type = 'coffre') >= 5 then
        raise exception 'Vous avez déjà 5 coffres, le maximum.';
    end if;

    insert into public.comptes (client_id, type, nom)
    values (auth.uid(), 'coffre', nom_propre)
    returning id into nouveau;
    return nouveau;
end;
$$;

-- 4. Transferts entre ses propres comptes
-- Même fonction qu'avant (20261207000000_transferts.sql), avec le refus d'un coffre comme source.
create or replace function public.transferer_entre_comptes(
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

    -- L'argent d'un coffre ne sort que par une demande de retrait, avec son délai
    if exists (select 1 from public.comptes where id = compte_source and type = 'coffre') then
        raise exception 'L''argent d''un coffre sort seulement par une demande de retrait.';
    end if;

    -- "for update" verrouille le compte source, comme dans creer_virement().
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

-- 5. Aucun virement ne part d'un coffre, et aucune carte ne le débite
-- Le déclencheur couvre creer_virement() et payer_demande() sans les réécrire.
create function public.refuser_sortie_coffre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (select 1 from public.comptes where id = new.compte_id and type = 'coffre') then
        raise exception 'L''argent d''un coffre sort seulement par une demande de retrait.';
    end if;
    return new;
end;
$$;

revoke execute on function public.refuser_sortie_coffre() from public, anon, authenticated;

create trigger sortie_coffre
    before insert on public.virements
    for each row execute function public.refuser_sortie_coffre();

-- Aucune carte ne débite un coffre
-- Le déclencheur couvre ajouter_carte() et personnaliser_carte() sans les réécrire.
create function public.refuser_carte_coffre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (select 1 from public.comptes where id = new.compte_id and type = 'coffre') then
        raise exception 'Un coffre ne porte pas de carte.';
    end if;
    return new;
end;
$$;

revoke execute on function public.refuser_carte_coffre() from public, anon, authenticated;

create trigger carte_coffre
    before insert or update of compte_id on public.cartes
    for each row execute function public.refuser_carte_coffre();

-- 6. Demander un retrait, avec la passkey ("ouvrir-coffre")
-- Le montant doit tenir dans le solde du coffre moins ses retraits déjà en attente.
-- Les détails signés sont le coffre et le montant. Le retrait s'ouvre après 3 jours.
create function public.demander_retrait_coffre(id_confirmation uuid, coffre uuid, montant bigint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    disponible bigint;
    nouveau    uuid;
begin
    -- "for update" verrouille le coffre contre deux demandes simultanées
    perform 1 from public.comptes
    where id = coffre and client_id = auth.uid() and type = 'coffre'
    for update;
    if not found then
        raise exception 'Coffre introuvable.';
    end if;

    if montant is null or montant < 1 then
        raise exception 'Le montant doit être d''au moins 0,01 $.';
    end if;

    select coalesce((select sum(montant_cents) from public.operations where compte_id = coffre), 0)
         - coalesce((select sum(montant_cents) from public.retraits_coffre
                     where coffre_id = coffre and statut = 'en_attente'), 0)
      into disponible;
    if montant > disponible then
        raise exception 'Solde du coffre insuffisant.';
    end if;

    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'ouvrir-coffre',
        jsonb_build_object('coffre', coffre, 'montant_cents', montant)
    ) then
        raise exception 'Signature par passkey requise.';
    end if;

    -- On garde l'appareil de la requête, coupé à 300 caractères
    insert into public.retraits_coffre (coffre_id, montant_cents, date_ouverture, appareil)
    values (
        coffre,
        montant,
        now() + 3 * interval '1 minute',
        left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300)
    )
    returning id into nouveau;
    return nouveau;
end;
$$;

-- 7. Annuler un retrait pendant son délai
-- Annuler protège le client, aucune passkey n'est donc demandée.
create function public.annuler_retrait_coffre(id_retrait uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.retraits_coffre
    set statut = 'annule'
    where id = id_retrait
      and statut = 'en_attente'
      and date_ouverture > now()
      and coffre_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Ce retrait ne peut plus être annulé.';
    end if;
end;
$$;

-- 8. Exécution des virements et des retraits échus
-- Même fonction qu'avant (20261211000000_ange_gardien.sql), avec les retraits de coffre à la fin.
create or replace function public.executer_virements_echus()
returns void
language sql
security definer
set search_path = ''
as $$
    with expires as (
        update public.virements
        set statut = 'annule'
        where statut = 'en_attente'
          and approbation = 'en_attente'
          and date_creation <= now() - interval '7 minutes'
        returning demande_id
    )
    update public.demandes_argent set statut = 'en_attente'
    where id in (select demande_id from expires);

    with echus as (
        update public.virements
        set statut = 'execute'
        where statut = 'en_attente'
          and date_execution <= now()
          and (approbation is null or approbation = 'approuve')
        returning compte_id, beneficiaire_id, montant_cents, demande_id,
                  greatest(date_execution, coalesce(date_approbation, date_execution)) as date_execution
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

    -- Retraits de coffre échus, une sortie du coffre et une entrée sur le compte chèques
    with retraits as (
        update public.retraits_coffre
        set statut = 'execute'
        where statut = 'en_attente'
          and date_ouverture <= now()
        returning coffre_id, montant_cents, date_ouverture
    ),
    sorties_coffre as (
        insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
        select r.coffre_id, 'Retrait vers le compte chèques', -r.montant_cents, 'Coffre', r.date_ouverture
        from retraits r
    )
    insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation)
    select (select id from public.comptes
            where client_id = c.client_id and type = 'cheque'
            order by date_creation limit 1),
           'Retrait du coffre ' || c.nom, r.montant_cents, 'Coffre', r.date_ouverture
    from retraits r
    join public.comptes c on c.id = r.coffre_id;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.creer_coffre(text) from public, anon;
grant execute on function public.creer_coffre(text) to authenticated;
revoke execute on function public.demander_retrait_coffre(uuid, uuid, bigint) from public, anon;
grant execute on function public.demander_retrait_coffre(uuid, uuid, bigint) to authenticated;
revoke execute on function public.annuler_retrait_coffre(uuid) from public, anon;
grant execute on function public.annuler_retrait_coffre(uuid) to authenticated;
