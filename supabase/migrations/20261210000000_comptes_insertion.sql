-- Un client peut ouvrir un compte uniquement pour sa propre fiche.
create policy "Un client ouvre ses propres comptes"
    on public.comptes for insert to authenticated
    with check ((select auth.uid()) = client_id);
