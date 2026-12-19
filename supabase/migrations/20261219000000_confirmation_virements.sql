-- Virements et paiements de demandes confirmés par passkey (T14)
--
-- Pourquoi cette migration ?
-- Une session volée ne doit pas suffire pour une opération sensible, comme le rappelle
-- 20261204000000_confirmations.sql. Pourtant creer_virement() et payer_demande() ne demandaient
-- aucune passkey, alors que choisir un ange gardien ou signer une demande en demandent une.
-- Envoyer de l'argent demande maintenant une confirmation signée par la passkey du client.
--
-- Contenu
--   1. creer_virement()   recréée avec id_confirmation, opération "envoyer-virement"
--   2. payer_demande()    recréée avec id_confirmation, opération "payer-demande"
--
-- Sécurité
-- Les détails signés sont exactement ceux de l'opération réalisée.
-- Une confirmation signée pour un montant ne peut donc pas servir à envoyer un autre montant.
-- Annuler un virement et refuser une demande restent sans passkey, pour se protéger vite.
-- Le déclencheur de l'ange gardien reste inchangé, il couvre toujours les deux fonctions.
--
-- Pour changer le SQL, créer une nouvelle migration.

-- On retire les anciennes versions pour qu'aucune ne reste appelable sans passkey
drop function public.creer_virement(uuid, uuid, bigint, text, int);
drop function public.payer_demande(uuid, uuid);

-- 1. Créer un virement
-- Mêmes vérifications qu'avant (20261206000000_virements.sql), puis la confirmation.
-- Les détails signés sont le compte, le bénéficiaire, le montant, le motif et le délai.
create function public.creer_virement(
    id_confirmation uuid,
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
    -- "for update" verrouille le compte contre deux virements simultanés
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

    -- Le disponible est le solde moins les virements en attente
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

    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'envoyer-virement',
        jsonb_build_object(
            'compte', compte,
            'beneficiaire', beneficiaire_virement,
            'montant_cents', montant,
            'motif', motif_virement,
            'delai_jours', delai_jours
        )
    ) then
        raise exception 'Signature par passkey requise.';
    end if;

    -- Démonstration, une minute vaut un jour
    insert into public.virements (compte_id, beneficiaire_id, montant_cents, motif, date_execution)
    values (compte, beneficiaire_virement, montant, motif_virement, now() + delai_jours * interval '1 minute')
    returning id into nouveau;

    return nouveau;
end;
$$;

-- 2. Payer une demande
-- Mêmes vérifications qu'avant (20261209000000_paiement_demandes.sql), puis la confirmation.
-- Les détails signés sont la demande et le compte qui paie.
create function public.payer_demande(id_confirmation uuid, id_demande uuid, compte uuid)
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
    -- "for update" empêche deux clics simultanés de payer deux fois la même demande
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

    -- Le disponible est le solde moins les virements en attente, comme dans creer_virement()
    select coalesce((select sum(montant_cents) from public.operations where compte_id = compte), 0)
         - coalesce((select sum(montant_cents) from public.virements
                     where compte_id = compte and statut = 'en_attente'), 0)
      into disponible;
    if demande.montant_cents > disponible then
        raise exception 'Solde insuffisant.';
    end if;

    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'payer-demande',
        jsonb_build_object('demande', id_demande, 'compte', compte)
    ) then
        raise exception 'Signature par passkey requise.';
    end if;

    -- Délai de 6 heures, soit 15 secondes en démonstration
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

-- Réservées aux clients connectés, comme avant
revoke execute on function public.creer_virement(uuid, uuid, uuid, bigint, text, int) from public, anon;
grant execute on function public.creer_virement(uuid, uuid, uuid, bigint, text, int) to authenticated;
revoke execute on function public.payer_demande(uuid, uuid, uuid) from public, anon;
grant execute on function public.payer_demande(uuid, uuid, uuid) to authenticated;
