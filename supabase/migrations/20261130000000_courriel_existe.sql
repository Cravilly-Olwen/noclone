-- Vérification d'un courriel à l'inscription (T06)
--
-- Pourquoi cette fonction ?
-- La fonction Edge refuse un courriel déjà utilisé avant que l'appareil crée une passkey
-- qui ne servirait à rien. La table auth.users n'est pas lisible directement, d'où cette fonction.
--
-- Sécurité
-- Réservée à la fonction Edge (clé secrète). Le navigateur ne peut pas l'appeler, sinon
-- n'importe qui pourrait savoir quels courriels ont un compte.
--
-- Déjà appliquée sur Supabase. Pour changer le SQL, créer une nouvelle migration.

create function public.courriel_existe(courriel text)
returns boolean
language sql
security definer
set search_path = ''
as $$
    select exists (select 1 from auth.users where lower(email) = lower(courriel));
$$;

-- Seule la fonction Edge (clé secrète) peut l'appeler, jamais le navigateur.
revoke execute on function public.courriel_existe(text) from public, anon, authenticated;
grant execute on function public.courriel_existe(text) to service_role;
