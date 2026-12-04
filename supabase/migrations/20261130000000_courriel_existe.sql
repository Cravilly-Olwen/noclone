-- T06, vérification d'un courriel à l'inscription
-- Permet à la fonction Edge de savoir si un courriel a déjà un compte,
-- avant que l'appareil crée une passkey qui ne servirait à rien.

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
