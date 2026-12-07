-- Demandes d'argent signées entre amis checkés (T15)
--
-- Pourquoi des demandes signées ?
-- Un client demande de l'argent à un ami checké et signe la demande avec sa passkey.
-- L'ami reçoit un lien, par exemple sur Instagram ou Snapchat, et le site lui montre si
-- la demande vient vraiment de son ami. Un pirate ne peut rien créer sans cette passkey.
--
-- Contenu
--   1. details et utiliser_confirmation_signee()   détails signés d'une confirmation
--   2. demandes_argent                             demandes, lisibles par l'auteur et le destinataire
--   3. creer_demande_argent()                      crée une demande signée
--
-- Sécurité
-- Le destinataire, le montant et le motif font partie du défi signé. Ils ne peuvent donc pas
-- être modifiés entre la signature et la création de la demande.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Détails signés d'une confirmation, par exemple le montant d'une demande d'argent
alter table public.confirmations add column details jsonb not null default '{}';

-- Comme utiliser_confirmation(), mais vérifie aussi que les détails signés sont exactement
-- ceux de l'opération réalisée. Réservée aux autres fonctions SQL, jamais appelée par le site.
create function public.utiliser_confirmation_signee(
    id_confirmation uuid,
    nom_operation text,
    details_signes jsonb
)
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
      and details = details_signes
      and date_expiration > now();
    return found;
end;
$$;

revoke execute on function public.utiliser_confirmation_signee(uuid, text, jsonb)
    from public, anon, authenticated;

-- 2. Demandes d'argent
-- Montant en cents, entre 0,01 $ et 1 000 $.
create table public.demandes_argent (
    id               uuid        primary key default gen_random_uuid(),
    auteur_id        uuid        not null references public.clients (id) on delete cascade,
    destinataire_id  uuid        not null references public.clients (id) on delete cascade,
    montant_cents    bigint      not null check (montant_cents between 1 and 100000),
    motif            text        not null check (char_length(motif) between 1 and 100),
    date_creation    timestamptz not null default now(),
    check (auteur_id <> destinataire_id)
);
create index demandes_argent_auteur_id_idx on public.demandes_argent (auteur_id);
create index demandes_argent_destinataire_id_idx on public.demandes_argent (destinataire_id);

-- Row Level Security
-- Une demande n'est lisible que par son auteur et son destinataire.
-- Aucune règle d'écriture, une demande ne se crée que par la fonction plus bas.
alter table public.demandes_argent enable row level security;

create policy "Un client lit les demandes qu'il a envoyées ou reçues"
    on public.demandes_argent for select to authenticated
    using ((select auth.uid()) in (auteur_id, destinataire_id));

-- 3. Créer une demande d'argent signée
-- Le destinataire doit être un ami checké, et la confirmation doit porter exactement
-- sur ce destinataire, ce montant et ce motif. Renvoie l'identifiant de la demande.
create function public.creer_demande_argent(
    id_confirmation uuid,
    destinataire uuid,
    montant bigint,
    motif_demande text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    nouvelle uuid;
begin
    if not exists (
        select 1 from public.amis
        where client_id = auth.uid() and ami_id = destinataire
    ) then
        raise exception 'Vous ne pouvez demander de l''argent qu''à un ami checké.';
    end if;

    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'demande-argent',
        jsonb_build_object('destinataire', destinataire, 'montant_cents', montant, 'motif', motif_demande)
    ) then
        raise exception 'Signature par passkey requise.';
    end if;

    insert into public.demandes_argent (auteur_id, destinataire_id, montant_cents, motif)
    values (auth.uid(), destinataire, montant, motif_demande)
    returning id into nouvelle;

    return nouvelle;
end;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.creer_demande_argent(uuid, uuid, bigint, text) from public, anon;
grant execute on function public.creer_demande_argent(uuid, uuid, bigint, text) to authenticated;
