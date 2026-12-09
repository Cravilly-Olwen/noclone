-- Cartes bancaires
-- Arnaque visée, une carte perdue ou volée est utilisée avant que le client ne s'en aperçoive.
-- Le client bloque sa carte en un clic, sans passkey, pour réagir le plus vite possible.
-- La débloquer demande une passkey : un voleur qui a pris le téléphone déverrouillé
-- ne peut pas la réactiver.

-- 1. Cartes des clients, une par compte chèques
-- Seuls les 4 derniers chiffres sont gardés : le numéro complet n'apporte rien à la démonstration.
create table public.cartes (
    id                 uuid        primary key default gen_random_uuid(),
    compte_id          uuid        not null references public.comptes (id) on delete cascade,
    derniers_chiffres  text        not null check (derniers_chiffres ~ '^[0-9]{4}$'),
    couleur            text        not null default 'cobalt'
                                   check (couleur in ('cobalt', 'emerald', 'cherry', 'lavender')),
    bloquee            boolean     not null default false,
    date_expiration    date        not null default (current_date + interval '4 years')::date
);
create index cartes_compte_id_idx on public.cartes (compte_id);

-- Row Level Security
-- Un client lit seulement les cartes de ses comptes.
-- Aucune règle d'écriture, tout passe par les fonctions plus bas.
alter table public.cartes enable row level security;

create policy "Un client lit les cartes de ses comptes"
    on public.cartes for select to authenticated
    using (compte_id in (select id from public.comptes where client_id = (select auth.uid())));

-- 2. Une carte pour chaque compte chèques
-- Le déclencheur couvre les nouveaux clients, l'insertion plus bas les clients existants.
create function public.creer_carte()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.cartes (compte_id, derniers_chiffres)
    values (new.id, lpad(floor(random() * 10000)::int::text, 4, '0'));
    return new;
end;
$$;

-- Personne ne peut appeler cette fonction directement, seul le déclencheur l'utilise.
revoke execute on function public.creer_carte() from public, anon, authenticated;

create trigger carte_compte_cheque
    after insert on public.comptes
    for each row
    when (new.type = 'cheque')
    execute function public.creer_carte();

insert into public.cartes (compte_id, derniers_chiffres)
select id, lpad(floor(random() * 10000)::int::text, 4, '0')
from public.comptes
where type = 'cheque';

-- 3. Bloquer une carte, immédiatement et sans passkey
create function public.bloquer_carte(id_carte uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    update public.cartes set bloquee = true
    where id = id_carte
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Carte introuvable.';
    end if;
end;
$$;

-- 4. Débloquer une carte, après une confirmation par passkey (opération « debloquer-carte »)
create function public.debloquer_carte(id_carte uuid, id_confirmation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.utiliser_confirmation(id_confirmation, 'debloquer-carte') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    update public.cartes set bloquee = false
    where id = id_carte
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Carte introuvable.';
    end if;
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.bloquer_carte(uuid) from public, anon;
grant execute on function public.bloquer_carte(uuid) to authenticated;
revoke execute on function public.debloquer_carte(uuid, uuid) from public, anon;
grant execute on function public.debloquer_carte(uuid, uuid) to authenticated;
