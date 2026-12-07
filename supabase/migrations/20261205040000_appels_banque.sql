-- Bonus « Est-ce vraiment nous ? » (T34)
--
-- Pourquoi ?
-- Dans la fraude au faux conseiller, l'escroc appelle avec le vrai numéro de la banque affiché
-- et pousse le client à déplacer son argent. Pendant l'appel, le client ouvre Noclone et vérifie
-- si un conseiller l'appelle vraiment. Si oui, le site affiche le prénom du conseiller et
-- un code à 4 chiffres que celui-ci doit lire. Sinon, il lui dit de raccrocher.
--
-- Contenu
--   1. appels_banque            appels en cours des conseillers Noclone
--   2. simuler_appel_banque()   démonstration seulement, un appel de 5 minutes
--   3. terminer_appel_banque()  quand le client raccroche
--
-- Sécurité
-- RLS activé. Un client ne voit que ses propres appels, et un fraudeur ne peut pas en créer.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

-- 1. Appels des conseillers Noclone
-- Dans une vraie banque, le logiciel des conseillers créerait ces lignes au début de chaque appel.
-- Pour la démonstration, la fonction simuler_appel_banque() plus bas les crée.
create table public.appels_banque (
    id          uuid        primary key default gen_random_uuid(),
    client_id   uuid        not null references public.clients (id) on delete cascade,
    conseiller  text        not null check (char_length(conseiller) between 1 and 50),
    code        text        not null check (code ~ '^[0-9]{4}$'),
    date_debut  timestamptz not null default now(),
    date_fin    timestamptz not null
);
create index appels_banque_client_id_idx on public.appels_banque (client_id);

-- Row Level Security
-- Un client ne voit que les appels qui lui sont destinés.
-- Aucune règle d'écriture, un appel ne peut pas être créé depuis le site.
alter table public.appels_banque enable row level security;

create policy "Un client lit les appels qui lui sont destinés"
    on public.appels_banque for select to authenticated
    using ((select auth.uid()) = client_id);

-- 2. Démonstration seulement, simuler l'appel d'un conseiller Noclone pendant 5 minutes
-- Le prénom du conseiller et le code sont tirés au hasard. L'appel précédent est remplacé.
create function public.simuler_appel_banque()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    conseillers text[] := array['Julie', 'Marc', 'Amina', 'Thomas', 'Sophie', 'Karim'];
begin
    delete from public.appels_banque where client_id = auth.uid();

    insert into public.appels_banque (client_id, conseiller, code, date_fin)
    values (
        auth.uid(),
        conseillers[1 + floor(random() * array_length(conseillers, 1))::int],
        lpad(floor(random() * 10000)::int::text, 4, '0'),
        now() + interval '5 minutes'
    );
end;
$$;

-- 3. Terminer l'appel, quand le client raccroche
create function public.terminer_appel_banque()
returns void
language sql
security definer
set search_path = ''
as $$
    delete from public.appels_banque where client_id = auth.uid();
$$;

-- Réservées aux clients connectés.
revoke execute on function public.simuler_appel_banque() from public, anon;
revoke execute on function public.terminer_appel_banque() from public, anon;
grant execute on function public.simuler_appel_banque() to authenticated;
grant execute on function public.terminer_appel_banque() to authenticated;
