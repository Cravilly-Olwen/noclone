-- Supprimer une carte
-- Sans passkey : comme le blocage, supprimer une carte retire un moyen de payer,
-- un voleur n'y gagne rien. La page demande une confirmation, la suppression est définitive.
create function public.supprimer_carte(id_carte uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    delete from public.cartes
    where id = id_carte
      and compte_id in (select id from public.comptes where client_id = auth.uid());
    if not found then
        raise exception 'Carte introuvable.';
    end if;
end;
$$;

-- Réservée aux clients connectés.
revoke execute on function public.supprimer_carte(uuid) from public, anon;
grant execute on function public.supprimer_carte(uuid) to authenticated;
