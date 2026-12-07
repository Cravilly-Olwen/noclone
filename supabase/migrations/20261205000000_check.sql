-- Le Check entre amis (T15)
--
-- Pourquoi un Check ?
-- Un pirate qui vole un compte Instagram écrit aux amis pour leur demander de l'argent.
-- Avec le Check, deux amis se vérifient une seule fois en personne. Le premier confirme
-- avec sa passkey et affiche un code QR valable deux minutes. Le second le scanne, confirme
-- à son tour, et les deux deviennent amis checkés. Le pirate n'a ni la passkey, ni l'ami devant lui.
--
-- Contenu
--   1. codes_check            codes affichés en QR, à usage unique
--   2. amis                   amis checkés, une ligne dans chaque sens
--   3. creer_code_check()     après une confirmation par passkey (opération « check »)
--   4. valider_code_check()   après une confirmation par passkey, renvoie le prénom de l'ami
--
-- Sécurité
-- RLS activé. Un client lit ses amis et leur fiche, mais les amis ne se créent que par le Check.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Codes Check affichés en QR, à usage unique
-- Le code est long et aléatoire, il ne peut pas être deviné.
create table public.codes_check (
    code             text        primary key,
    client_id        uuid        not null references public.clients (id) on delete cascade,
    date_expiration  timestamptz not null
);

-- 2. Amis checkés
-- Une ligne dans chaque sens, pour que chacun retrouve facilement ses amis.
create table public.amis (
    client_id   uuid        not null references public.clients (id) on delete cascade,
    ami_id      uuid        not null references public.clients (id) on delete cascade,
    date_check  timestamptz not null default now(),
    primary key (client_id, ami_id),
    check (client_id <> ami_id)
);
create index amis_ami_id_idx on public.amis (ami_id);

-- Row Level Security
-- Les codes ne sont lus par personne depuis le site, seules les fonctions plus bas y accèdent.
-- Un client lit ses propres amis, ainsi que leur prénom et leur nom.
-- Aucune règle d'écriture, les amis ne se créent que par le Check.
alter table public.codes_check enable row level security;
alter table public.amis        enable row level security;

create policy "Un client lit ses propres amis"
    on public.amis for select to authenticated
    using ((select auth.uid()) = client_id);

create policy "Un client lit la fiche de ses amis"
    on public.clients for select to authenticated
    using (id in (select ami_id from public.amis where client_id = (select auth.uid())));

-- 3. Afficher son code Check, après une confirmation par passkey
-- Un seul code à la fois par client, l'ancien est remplacé.
create function public.creer_code_check(id_confirmation uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    nouveau_code text;
begin
    if not public.utiliser_confirmation(id_confirmation, 'check') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    -- Ménage des codes expirés et de l'ancien code de ce client.
    delete from public.codes_check
    where client_id = auth.uid() or date_expiration < now();

    nouveau_code := replace(gen_random_uuid()::text, '-', '');
    insert into public.codes_check (code, client_id, date_expiration)
    values (nouveau_code, auth.uid(), now() + interval '2 minutes');

    return nouveau_code;
end;
$$;

-- 4. Valider le code Check d'un ami, après une confirmation par passkey
-- Le code est supprimé dans la même requête, il ne sert qu'une fois.
-- Renvoie le prénom de l'ami, pour l'afficher.
create function public.valider_code_check(code_check text, id_confirmation uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    auteur     uuid;
    prenom_ami text;
begin
    if not public.utiliser_confirmation(id_confirmation, 'check') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    delete from public.codes_check
    where code = code_check and date_expiration > now()
    returning client_id into auteur;

    if auteur is null then
        raise exception 'Ce code Check a expiré ou a déjà servi. Demandez à votre ami d''en afficher un nouveau.';
    end if;
    if auteur = auth.uid() then
        raise exception 'Ce code est le vôtre. Faites scanner votre code par votre ami.';
    end if;

    -- Si les deux étaient déjà amis, la date du Check est simplement mise à jour.
    insert into public.amis (client_id, ami_id)
    values (auth.uid(), auteur), (auteur, auth.uid())
    on conflict (client_id, ami_id) do update set date_check = now();

    select prenom into prenom_ami from public.clients where id = auteur;
    return prenom_ami;
end;
$$;

-- Réservées aux clients connectés.
revoke execute on function public.creer_code_check(uuid) from public, anon;
revoke execute on function public.valider_code_check(text, uuid) from public, anon;
grant execute on function public.creer_code_check(uuid) to authenticated;
grant execute on function public.valider_code_check(text, uuid) to authenticated;
