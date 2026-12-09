-- Paiement des demandes d'argent signées
-- Le destinataire d'une demande peut la payer ou la refuser depuis l'application.
-- Payer crée un virement, avec un délai de sécurité plus court qu'un virement ordinaire :
-- la demande est déjà signée par la passkey d'un ami checké, un compte piraté ne peut pas
-- en fabriquer. Le délai laisse quand même le temps d'annuler une erreur.

-- 1. Statut d'une demande
alter table public.demandes_argent
    add column statut text not null default 'en_attente'
    check (statut in ('en_attente', 'payee', 'refusee'));

-- 2. Lien entre un virement et la demande qu'il paie
-- Sert à remettre la demande en attente si le virement est annulé.
alter table public.virements
    add column demande_id uuid references public.demandes_argent (id) on delete set null;

-- 3. Payer une demande
-- Seul le destinataire paie, une seule fois, depuis un de ses comptes avec assez d'argent.
-- Délai de 6 heures. Démonstration, 1 minute = 1 jour : 6 heures durent 15 secondes.
create function public.payer_demande(id_demande uuid, compte uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    demande    public.demandes_argent;
    disponible bigint;
    nouveau    uuid;
begin
    -- « for update » : deux clics simultanés ne peuvent pas payer deux fois la même demande.
    select * into demande from public.demandes_argent
    where id = id_demande and destinataire_id = auth.uid() and statut = 'en_attente'
    for update;
    if not found then
        raise exception 'Cette demande ne peut pas être payée.';
    end if;

    perform 1 from public.comptes where id = compte and client_id = auth.uid() for update;
    if not found then
        raise exception 'Compte introuvable.';
    end if;

    -- Disponible = solde moins les virements en attente, comme dans creer_virement().
    select coalesce((select sum(montant_cents) from public.operations where compte_id = compte), 0)
         - coalesce((select sum(montant_cents) from public.virements
                     where compte_id = compte and statut = 'en_attente'), 0)
      into disponible;
    if demande.montant_cents > disponible then
        raise exception 'Solde insuffisant.';
    end if;

    insert into public.virements
        (compte_id, beneficiaire_id, montant_cents, motif, date_execution, demande_id)
    values
        (compte, demande.auteur_id, demande.montant_cents, demande.motif,
         now() + interval '15 seconds', id_demande)
    returning id into nouveau;

    update public.demandes_argent set statut = 'payee' where id = id_demande;
    return nouveau;
end;
$$;

-- 4. Refuser une demande
create function public.refuser_demande(id_demande uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.demandes_argent set statut = 'refusee'
    where id = id_demande and destinataire_id = auth.uid() and statut = 'en_attente';
    if not found then
        raise exception 'Cette demande ne peut pas être refusée.';
    end if;
end;
$$;

-- 5. Annuler un virement remet aussi sa demande en attente
-- Même fonction qu'avant (20261206000000_virements.sql), avec la dernière requête en plus.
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
      and date_execution > now()
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Ce virement ne peut plus être annulé.';
    end if;

    update public.demandes_argent set statut = 'en_attente'
    where id = (select demande_id from public.virements where id = id_virement);
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.payer_demande(uuid, uuid) from public, anon;
grant execute on function public.payer_demande(uuid, uuid) to authenticated;
revoke execute on function public.refuser_demande(uuid) from public, anon;
grant execute on function public.refuser_demande(uuid) to authenticated;
