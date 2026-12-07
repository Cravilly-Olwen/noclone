-- Récupération du compte avec un code de récupération (T15)
--
-- Pourquoi un code et pas un lien par courriel ?
-- Un client qui a perdu toutes ses passkeys récupère son compte avec son courriel et un code
-- noté sur papier, puis crée une nouvelle passkey. Avec un lien par courriel, un pirate
-- qui contrôle la boîte courriel prendrait le compte.
--
-- Contenu
--   1. Nouveau type de défi « recuperation »
--   2. codes_recuperation et empreinte_code()   un code par client, seule son empreinte est gardée
--   3. creer_code_recuperation()                après une confirmation par passkey, page Sécurité
--   4. verifier_code_recuperation()             pour la fonction Edge seulement
--   5. utiliser_code_recuperation()             pour la fonction Edge seulement, usage unique
--
-- Sécurité
-- Le code est affiché une seule fois et n'est jamais stocké, seulement son empreinte SHA-256.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Nouveau type de défi, pour la nouvelle passkey créée pendant la récupération
alter table public.defis drop constraint defis_type_check;
alter table public.defis add constraint defis_type_check
    check (type in ('inscription', 'connexion', 'confirmation', 'ajout', 'recuperation'));

-- 2. Codes de récupération, un seul par client
create table public.codes_recuperation (
    client_id      uuid        primary key references public.clients (id) on delete cascade,
    empreinte      text        not null,
    date_creation  timestamptz not null default now()
);

-- Row Level Security
-- Un client voit seulement s'il a un code, et depuis quand. Le code lui-même n'est jamais stocké.
alter table public.codes_recuperation enable row level security;

create policy "Un client lit son propre code de récupération"
    on public.codes_recuperation for select to authenticated
    using ((select auth.uid()) = client_id);

-- Empreinte SHA-256 d'un code, sans tirets ni espaces et en majuscules.
-- La fonction Edge calcule la même empreinte de son côté.
create function public.empreinte_code(code text)
returns text
language sql
immutable
set search_path = ''
as $$
    select encode(sha256(convert_to(upper(regexp_replace(code, '[^0-9A-Za-z]', '', 'g')), 'UTF8')), 'hex');
$$;

-- 3. Générer un nouveau code, après une confirmation par passkey
-- 24 caractères hexadécimaux aléatoires, affichés en six groupes de quatre.
-- L'ancien code est remplacé. Renvoie le code, affiché une seule fois.
create function public.creer_code_recuperation(id_confirmation uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    brut text;
begin
    if not public.utiliser_confirmation(id_confirmation, 'code-recuperation') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    brut := upper(
        substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
        || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
    );

    insert into public.codes_recuperation (client_id, empreinte)
    values (auth.uid(), public.empreinte_code(brut))
    on conflict (client_id) do update
        set empreinte = excluded.empreinte, date_creation = now();

    return regexp_replace(brut, '(.{4})(?!$)', '\1-', 'g');
end;
$$;

revoke execute on function public.creer_code_recuperation(uuid) from public, anon;
grant execute on function public.creer_code_recuperation(uuid) to authenticated;

-- 4. Vérifier un courriel et un code, pour la fonction Edge seulement
-- Renvoie l'identifiant du client, ou null si le courriel ou le code est faux.
create function public.verifier_code_recuperation(courriel text, empreinte_code text)
returns uuid
language sql
security definer
set search_path = ''
as $$
    select c.client_id
    from public.codes_recuperation c
    join auth.users u on u.id = c.client_id
    where lower(u.email) = lower(courriel) and c.empreinte = empreinte_code;
$$;

-- 5. Utiliser le code, pour la fonction Edge seulement
-- Le code est supprimé dans la même requête, il ne sert qu'une fois.
create function public.utiliser_code_recuperation(client uuid, empreinte_code text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.codes_recuperation
    where client_id = client and empreinte = empreinte_code;
    return found;
end;
$$;

-- Ces deux fonctions ne sont jamais appelées par le navigateur, seulement par la fonction Edge.
revoke execute on function public.verifier_code_recuperation(text, text) from public, anon, authenticated;
revoke execute on function public.utiliser_code_recuperation(uuid, text) from public, anon, authenticated;
grant execute on function public.verifier_code_recuperation(text, text) to service_role;
grant execute on function public.utiliser_code_recuperation(uuid, text) to service_role;
