-- Quittes, les dépenses partagées entre amis (T21)
--
-- Pourquoi Quittes ?
-- Entre amis, on avance une pizza ou un taxi, puis il faut relancer pour être remboursé.
-- Un fraudeur profite de cette habitude et réclame une dette qui n'a jamais existé.
-- Ici, une dépense ne compte que si la personne qui doit la valide avec sa passkey.
-- On additionne ensuite les dettes dans les deux sens et on ne règle que la différence.
--
-- Contenu
--   1. dettes                dépenses notées entre deux amis checkés
--   2. mes_dettes()          dettes du client avec leur état, calculé à la lecture
--   3. inscrire_dette()      le créancier propose une dépense à un ami
--   4. valider_dette()       confirmée par passkey, opération "valider-dette"
--      refuser_dette()       sans passkey, pour se protéger vite
--   5. regler_quittes()      règle la différence par un virement "envoyer-virement"
--
-- Règles
--   - Une dette va de 0,01 $ à 1 000 $, entre deux amis checkés.
--   - Le règlement est un virement normal d'un jour, soit une minute en démonstration.
--     Le délai, l'annulation et l'ange gardien s'appliquent donc sans rien réécrire.
--   - Si le virement est annulé, ses dettes redeviennent dues.
--   - En détresse, aucune dette ne se lit et aucune fonction n'aboutit.
--
-- Pour changer le SQL, créer une nouvelle migration.

-- 1. Dettes entre amis
-- Montant en cents. virement_id reste vide tant qu'aucun règlement n'a été demandé.
-- Le statut ne dit pas si la dette est réglée, car cela dépend du virement.
create table public.dettes (
    id               uuid        primary key default gen_random_uuid(),
    creancier_id     uuid        not null references public.clients (id) on delete cascade,
    debiteur_id      uuid        not null references public.clients (id) on delete cascade,
    montant_cents    bigint      not null check (montant_cents between 1 and 100000),
    motif            text        not null check (char_length(motif) between 1 and 100),
    statut           text        not null default 'proposee'
                                 check (statut in ('proposee', 'validee', 'refusee')),
    date_creation    timestamptz not null default now(),
    date_validation  timestamptz,
    virement_id      uuid        references public.virements (id),
    check (creancier_id <> debiteur_id),
    check ((statut = 'validee') = (date_validation is not null)),
    check (virement_id is null or statut = 'validee')
);
create index dettes_creancier_id_idx on public.dettes (creancier_id);
create index dettes_debiteur_id_idx on public.dettes (debiteur_id);
create index dettes_virement_id_idx on public.dettes (virement_id);

-- Row Level Security
-- Le créancier et le débiteur lisent la dette, jamais en détresse.
-- Aucune règle d'écriture, tout passe par les fonctions plus bas.
alter table public.dettes enable row level security;

create policy "Un client lit ses dettes et celles de ses amis envers lui"
    on public.dettes for select to authenticated
    using ((select auth.uid()) in (creancier_id, debiteur_id) and not (select public.en_detresse()));

-- 2. Dettes du client avec leur état
-- Le créancier ne lit pas le virement de son ami, cette fonction lui donne donc seulement l'état.
-- Une dette validée est en cours de règlement avec un virement en attente, réglée avec un virement
-- exécuté, et de nouveau due avec un virement annulé.
create function public.mes_dettes()
returns table (
    id             uuid,
    creancier_id   uuid,
    debiteur_id    uuid,
    montant_cents  bigint,
    motif          text,
    etat           text,
    date_creation  timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
    select d.id, d.creancier_id, d.debiteur_id, d.montant_cents, d.motif,
           case
               when v.statut = 'en_attente' then 'en_reglement'
               when v.statut = 'execute' then 'reglee'
               else d.statut
           end,
           d.date_creation
    from public.dettes d
    left join public.virements v on v.id = d.virement_id
    where auth.uid() in (d.creancier_id, d.debiteur_id)
      and not public.en_detresse()
    order by d.date_creation desc;
$$;

-- 3. Inscrire une dépense
-- Le client connecté est le créancier. La dette ne compte pas tant que l'ami ne l'a pas validée.
create function public.inscrire_dette(debiteur uuid, montant bigint, motif text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    motif_propre text := btrim(coalesce(motif, ''));
    nouvelle     uuid;
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    if debiteur = auth.uid() then
        raise exception 'Vous ne pouvez pas vous devoir de l''argent.';
    end if;
    if not exists (
        select 1 from public.amis
        where client_id = auth.uid() and ami_id = debiteur
    ) then
        raise exception 'Vous ne pouvez partager une dépense qu''avec un ami checké.';
    end if;
    if montant is null or montant not between 1 and 100000 then
        raise exception 'Le montant doit être compris entre 0,01 $ et 1 000 $.';
    end if;
    if char_length(motif_propre) not between 1 and 100 then
        raise exception 'Le motif doit compter de 1 à 100 caractères.';
    end if;

    insert into public.dettes (creancier_id, debiteur_id, montant_cents, motif)
    values (auth.uid(), debiteur, montant, motif_propre)
    returning id into nouvelle;
    return nouvelle;
end;
$$;

-- 4. Répondre à une dépense proposée
-- Seul le débiteur répond, une seule fois. Les détails signés sont la dette et le montant.
create function public.valider_dette(id_confirmation uuid, id_dette uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    dette public.dettes;
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    -- "for update" empêche de valider et de refuser la même dette en même temps
    select * into dette from public.dettes
    where id = id_dette and debiteur_id = auth.uid() and statut = 'proposee'
    for update;
    if not found then
        raise exception 'Cette dépense ne peut pas être validée.';
    end if;

    if not public.utiliser_confirmation_signee(
        id_confirmation,
        'valider-dette',
        jsonb_build_object('dette', id_dette, 'montant_cents', dette.montant_cents)
    ) then
        raise exception 'Signature par passkey requise.';
    end if;

    update public.dettes set statut = 'validee', date_validation = now() where id = id_dette;
end;
$$;

-- Refuser protège le client, aucune passkey n'est donc demandée
create function public.refuser_dette(id_dette uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    update public.dettes set statut = 'refusee'
    where id = id_dette and debiteur_id = auth.uid() and statut = 'proposee';
    if not found then
        raise exception 'Cette dépense ne peut pas être refusée.';
    end if;
end;
$$;

-- 5. Régler la différence avec un ami
-- On additionne les dettes dues dans les deux sens, et seul celui qui doit la différence peut payer.
-- creer_virement() vérifie la signature de ce montant exact, l'ami, le compte et le solde.
-- Une dette validée entre la signature et l'appel change le montant, et la signature ne suffit plus.
create function public.regler_quittes(id_confirmation uuid, ami uuid, compte uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    dues     uuid[];
    montant  bigint;
    virement uuid;
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    -- "for update" empêche deux clics simultanés de régler deux fois les mêmes dettes
    select array_agg(d.id), sum(case when d.debiteur_id = auth.uid() then d.montant_cents
                                     else -d.montant_cents end)
      into dues, montant
    from (
        select * from public.dettes
        where statut = 'validee'
          and ((debiteur_id = auth.uid() and creancier_id = ami)
               or (debiteur_id = ami and creancier_id = auth.uid()))
          and (virement_id is null
               or virement_id in (select id from public.virements where statut = 'annule'))
        order by id
        for update
    ) d;
    if coalesce(montant, 0) <= 0 then
        raise exception 'Vous ne devez rien à cet ami.';
    end if;

    virement := public.creer_virement(id_confirmation, compte, ami, montant, 'Quittes', 1);
    update public.dettes set virement_id = virement where id = any (dues);
    return virement;
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.mes_dettes() from public, anon;
grant execute on function public.mes_dettes() to authenticated;
revoke execute on function public.inscrire_dette(uuid, bigint, text) from public, anon;
grant execute on function public.inscrire_dette(uuid, bigint, text) to authenticated;
revoke execute on function public.valider_dette(uuid, uuid) from public, anon;
grant execute on function public.valider_dette(uuid, uuid) to authenticated;
revoke execute on function public.refuser_dette(uuid) from public, anon;
grant execute on function public.refuser_dette(uuid) to authenticated;
revoke execute on function public.regler_quittes(uuid, uuid, uuid) from public, anon;
grant execute on function public.regler_quittes(uuid, uuid, uuid) to authenticated;
