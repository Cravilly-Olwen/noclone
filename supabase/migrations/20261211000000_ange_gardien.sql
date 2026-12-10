-- Ange gardien (bonus)
-- Arnaque visée : un fraudeur met la victime sous pression, au téléphone, pour qu'elle vide
-- son compte. Le délai des virements ne suffit pas si elle reste manipulée pendant tout ce temps.
-- Parade : un ami checké, l'ange gardien, doit donner son accord avant qu'un virement
-- au-dessus d'un seuil ne parte. Le fraudeur doit convaincre deux personnes, dont une
-- qu'il n'a pas au téléphone.
--
-- Règles
--   - L'ange gardien est un ami checké, choisi avec la passkey.
--   - Renforcer la protection (baisser le seuil) est immédiat.
--   - La retirer prend 3 jours (3 minutes en démo) : un fraudeur ne peut pas la faire
--     désactiver pendant l'appel.
--   - Un virement au-dessus du seuil part seulement s'il est approuvé ET que son délai est écoulé.
--   - Sans réponse de l'ange gardien après 7 jours (7 minutes en démo), il est annulé.
--   - Les transferts entre ses propres comptes ne sont pas concernés.

-- 1. Ange gardien de chaque client
-- date_retrait : fin de la protection demandée par le client, vide tant qu'elle est active.
create table public.anges_gardiens (
    client_id     uuid        primary key references public.clients (id) on delete cascade,
    ange_id       uuid        not null references public.clients (id) on delete cascade,
    seuil_cents   bigint      not null check (seuil_cents > 0),
    date_retrait  timestamptz,
    check (ange_id <> client_id)
);

-- Row Level Security
-- Le client lit son ange gardien, l'ange gardien lit qui il protège.
-- Aucune règle d'écriture, tout passe par les fonctions plus bas.
alter table public.anges_gardiens enable row level security;

create policy "Un client lit son ange gardien et ceux qu'il protège"
    on public.anges_gardiens for select to authenticated
    using ((select auth.uid()) in (client_id, ange_id));

-- 2. Accord de l'ange gardien sur les virements
-- approbation vide : pas besoin d'accord (virement sous le seuil, ou pas d'ange gardien).
alter table public.virements
    add column approbation text check (approbation in ('en_attente', 'approuve', 'refuse')),
    add column date_approbation timestamptz;

-- Déclencheur : tout nouveau virement au-dessus du seuil attend l'accord de l'ange gardien.
-- Il couvre creer_virement() et payer_demande() sans les réécrire.
create function public.demander_accord_ange()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1 from public.anges_gardiens g
        join public.comptes c on c.client_id = g.client_id
        where c.id = new.compte_id
          and new.montant_cents >= g.seuil_cents
          and (g.date_retrait is null or g.date_retrait > now())
    ) then
        new.approbation := 'en_attente';
    end if;
    return new;
end;
$$;

revoke execute on function public.demander_accord_ange() from public, anon, authenticated;

create trigger accord_ange
    before insert on public.virements
    for each row execute function public.demander_accord_ange();

-- 3. Choisir son ange gardien, ou baisser son seuil, avec la passkey ("choisir-ange-gardien")
-- Si un ange gardien est déjà actif, seul un seuil plus bas est accepté : changer d'ange
-- ou monter le seuil affaiblirait la protection, il faut d'abord la retirer.
create function public.choisir_ange_gardien(id_confirmation uuid, ange uuid, seuil bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    actuel public.anges_gardiens;
begin
    if not public.utiliser_confirmation(id_confirmation, 'choisir-ange-gardien') then
        raise exception 'Confirmation par passkey requise.';
    end if;
    if not exists (select 1 from public.amis where client_id = auth.uid() and ami_id = ange) then
        raise exception 'Votre ange gardien doit être un ami checké.';
    end if;
    if seuil is null or seuil <= 0 then
        raise exception 'Le seuil doit être supérieur à 0 $.';
    end if;

    select * into actuel from public.anges_gardiens where client_id = auth.uid() for update;
    if found and (actuel.date_retrait is null or actuel.date_retrait > now())
       and (actuel.ange_id <> ange or seuil > actuel.seuil_cents) then
        raise exception 'Pour changer d''ange gardien ou monter le seuil, retirez d''abord la protection.';
    end if;

    insert into public.anges_gardiens (client_id, ange_id, seuil_cents)
    values (auth.uid(), ange, seuil)
    on conflict (client_id) do update
        set ange_id = excluded.ange_id, seuil_cents = excluded.seuil_cents, date_retrait = null;
end;
$$;

-- 4. Retirer son ange gardien, effectif dans 3 jours (3 minutes en démo)
create function public.retirer_ange_gardien()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
    fin timestamptz;
begin
    update public.anges_gardiens
    set date_retrait = now() + interval '3 minutes'
    where client_id = auth.uid() and date_retrait is null
    returning date_retrait into fin;
    if not found then
        raise exception 'Aucun ange gardien actif.';
    end if;
    return fin;
end;
$$;

-- 5. Virements qui attendent l'accord de l'ange gardien connecté
-- L'ange gardien ne lit pas les comptes de son proche : seulement ces virements-là.
create function public.virements_a_approuver()
returns table (
    id            uuid,
    auteur        text,
    beneficiaire  text,
    montant_cents bigint,
    motif         text,
    date_creation timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
    select v.id, a.prenom || ' ' || a.nom, b.prenom || ' ' || b.nom,
           v.montant_cents, v.motif, v.date_creation
    from public.virements v
    join public.comptes c on c.id = v.compte_id
    join public.anges_gardiens g on g.client_id = c.client_id
    join public.clients a on a.id = c.client_id
    join public.clients b on b.id = v.beneficiaire_id
    where g.ange_id = auth.uid()
      and v.statut = 'en_attente'
      and v.approbation = 'en_attente'
    order by v.date_creation;
$$;

-- 6. Approuver (avec la passkey, "approuver-virement") ou refuser (sans, c'est la prudence)
create function public.approuver_virement(id_virement uuid, id_confirmation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.utiliser_confirmation(id_confirmation, 'approuver-virement') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    update public.virements v
    set approbation = 'approuve', date_approbation = now()
    from public.comptes c, public.anges_gardiens g
    where v.id = id_virement
      and c.id = v.compte_id
      and g.client_id = c.client_id
      and g.ange_id = auth.uid()
      and v.statut = 'en_attente'
      and v.approbation = 'en_attente';
    if not found then
        raise exception 'Virement introuvable ou déjà traité.';
    end if;
end;
$$;

create function public.refuser_virement(id_virement uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    demande uuid;
begin
    update public.virements v
    set approbation = 'refuse', statut = 'annule', date_approbation = now()
    from public.comptes c, public.anges_gardiens g
    where v.id = id_virement
      and c.id = v.compte_id
      and g.client_id = c.client_id
      and g.ange_id = auth.uid()
      and v.statut = 'en_attente'
      and v.approbation = 'en_attente'
    returning v.demande_id into demande;
    if not found then
        raise exception 'Virement introuvable ou déjà traité.';
    end if;

    -- comme annuler_virement() : une demande d'argent payée par ce virement redevient à payer
    update public.demandes_argent set statut = 'en_attente' where id = demande;
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.choisir_ange_gardien(uuid, uuid, bigint) from public, anon;
grant execute on function public.choisir_ange_gardien(uuid, uuid, bigint) to authenticated;
revoke execute on function public.retirer_ange_gardien() from public, anon;
grant execute on function public.retirer_ange_gardien() to authenticated;
revoke execute on function public.virements_a_approuver() from public, anon;
grant execute on function public.virements_a_approuver() to authenticated;
revoke execute on function public.approuver_virement(uuid, uuid) from public, anon;
grant execute on function public.approuver_virement(uuid, uuid) to authenticated;
revoke execute on function public.refuser_virement(uuid) from public, anon;
grant execute on function public.refuser_virement(uuid) to authenticated;

-- 7. Exécution des virements
-- Même fonction qu'avant (20261209010000_compte_demande.sql), avec deux changements :
--   - un virement qui attend l'ange gardien ne part pas, même si son délai est écoulé ;
--     une fois approuvé, il part au plus tard des deux : fin du délai ou accord ;
--   - sans réponse après 7 jours (7 minutes en démo), il est annulé.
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
$$;

-- 8. Annuler un virement : aussi possible tant qu'il attend l'ange gardien
-- Même fonction qu'avant (20261209000000_paiement_demandes.sql). Sans ce changement,
-- un virement dont le délai est écoulé mais qui attend l'accord ne pourrait plus être annulé.
create or replace function public.annuler_virement(id_virement uuid)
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
      and (date_execution > now() or approbation = 'en_attente')
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Ce virement ne peut plus être annulé.';
    end if;

    update public.demandes_argent set statut = 'en_attente'
    where id = (select demande_id from public.virements where id = id_virement);
end;
$$;
