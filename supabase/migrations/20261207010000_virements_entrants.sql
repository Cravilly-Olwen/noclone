-- Virements entrants en attente
-- L'ami qui va recevoir un virement le voit arriver, avec le nom de l'auteur et le délai restant.
-- Le RLS de la table virements ne montre que les virements de ses propres comptes, et l'ami
-- ne peut pas lire les comptes de l'auteur. Cette fonction renvoie donc seulement ce qu'il
-- doit voir, sans ouvrir la table entière.
create function public.virements_entrants()
returns table (
    id             uuid,
    auteur         text,
    montant_cents  bigint,
    motif          text,
    date_execution timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
    select v.id, a.prenom || ' ' || a.nom, v.montant_cents, v.motif, v.date_execution
    from public.virements v
    join public.comptes c on c.id = v.compte_id
    join public.clients a on a.id = c.client_id
    where v.beneficiaire_id = auth.uid()
      and v.statut = 'en_attente'
    order by v.date_execution;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.virements_entrants() from public, anon;
grant execute on function public.virements_entrants() to authenticated;
