-- Cartes : numéro complet valide, ajout de cartes et personnalisation
-- Le numéro a 16 chiffres et passe le contrôle de Luhn, comme une vraie carte.
-- Il reste fictif : Noclone n'est relié à aucun réseau de paiement.
-- Le client peut ajouter une carte (avec sa passkey, c'est un nouveau moyen de payer),
-- choisir le compte qu'elle débite, sa couleur et un surnom.

-- 1. Contrôle de Luhn
-- En partant de la droite, un chiffre sur deux est doublé (moins 9 s'il dépasse 9).
-- La somme de tous les chiffres doit être un multiple de 10.
create function public.numero_carte_valide(numero text)
returns boolean
language sql
immutable
set search_path = ''
as $$
    select numero ~ '^[0-9]{16}$' and (
        select sum(
            case when (16 - i) % 2 = 1
                 then (substr(numero, i, 1)::int * 2) % 10 + (substr(numero, i, 1)::int * 2) / 10
                 else substr(numero, i, 1)::int
            end
        ) % 10 = 0
        from generate_series(1, 16) as i
    );
$$;

-- 2. Générer un numéro valide
-- 15 chiffres au hasard commençant par 4, puis le chiffre de contrôle qui complète Luhn.
create function public.generer_numero_carte()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
    base   text := '4' || lpad(floor(random() * 1e14)::bigint::text, 14, '0');
    somme  int  := 0;
    chiffre int;
begin
    for i in 1..15 loop
        chiffre := substr(base, i, 1)::int;
        -- une fois le 16e chiffre ajouté, ce chiffre sera à la position 16 - i depuis la droite
        if (16 - i) % 2 = 1 then
            chiffre := chiffre * 2;
            if chiffre > 9 then chiffre := chiffre - 9; end if;
        end if;
        somme := somme + chiffre;
    end loop;
    return base || ((10 - somme % 10) % 10)::text;
end;
$$;

revoke execute on function public.generer_numero_carte() from public, anon, authenticated;

-- 3. Numéro complet et surnom
-- Les cartes existantes reçoivent un numéro neuf. Le contrôle de Luhn devient une contrainte :
-- un numéro invalide ne peut plus entrer dans la table.
alter table public.cartes
    add column numero text,
    add column surnom text check (char_length(surnom) between 1 and 30);
update public.cartes set numero = public.generer_numero_carte();
alter table public.cartes
    alter column numero set not null,
    add constraint cartes_numero_valide check (public.numero_carte_valide(numero)),
    add constraint cartes_numero_unique unique (numero),
    drop column derniers_chiffres;

-- Le déclencheur des nouveaux comptes chèques utilise désormais le numéro complet.
create or replace function public.creer_carte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.cartes (compte_id, numero) values (new.id, public.generer_numero_carte());
    return new;
end;
$$;

-- 4. Ajouter une carte, après une confirmation par passkey (opération « ajouter-carte »)
create function public.ajouter_carte(
    id_confirmation uuid,
    compte uuid,
    couleur_carte text default 'cobalt',
    surnom_carte text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    nouvelle uuid;
begin
    if not public.utiliser_confirmation(id_confirmation, 'ajouter-carte') then
        raise exception 'Confirmation par passkey requise.';
    end if;
    if not exists (select 1 from public.comptes where id = compte and client_id = auth.uid()) then
        raise exception 'Compte introuvable.';
    end if;

    insert into public.cartes (compte_id, numero, couleur, surnom)
    values (compte, public.generer_numero_carte(), couleur_carte, nullif(trim(surnom_carte), ''))
    returning id into nouvelle;
    return nouvelle;
end;
$$;

-- 5. Personnaliser une carte : compte débité, couleur et surnom
create function public.personnaliser_carte(
    id_carte uuid,
    compte uuid,
    couleur_carte text,
    surnom_carte text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not exists (select 1 from public.comptes where id = compte and client_id = auth.uid()) then
        raise exception 'Compte introuvable.';
    end if;

    update public.cartes
    set compte_id = compte, couleur = couleur_carte, surnom = nullif(trim(surnom_carte), '')
    where id = id_carte
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Carte introuvable.';
    end if;
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.ajouter_carte(uuid, uuid, text, text) from public, anon;
grant execute on function public.ajouter_carte(uuid, uuid, text, text) to authenticated;
revoke execute on function public.personnaliser_carte(uuid, uuid, text, text) from public, anon;
grant execute on function public.personnaliser_carte(uuid, uuid, text, text) to authenticated;

-- 6. Vérification à l'application de la migration
-- Des numéros connus valides et invalides, puis 1 000 numéros générés : tout doit passer Luhn.
do $$
begin
    assert public.numero_carte_valide('4539578763621486'), 'numéro valide refusé';
    assert not public.numero_carte_valide('4539578763621487'), 'numéro invalide accepté';
    assert not public.numero_carte_valide('453957876362148'), '15 chiffres acceptés';
    assert (select bool_and(public.numero_carte_valide(public.generer_numero_carte()))
            from generate_series(1, 1000)), 'numéro généré invalide';
end;
$$;
