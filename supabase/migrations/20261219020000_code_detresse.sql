-- Code de détresse et compte factice (T17)
--
-- Pourquoi un code de détresse ?
-- Quelqu'un force le client à ouvrir l'application et à faire un virement.
-- Le client obéit, mais tape un second code, réservé aux menaces.
-- Un faux compte presque vide s'ouvre, et rien à l'écran ne trahit la différence.
--
-- Contenu
--   1. codes_ouverture              empreintes du code habituel et du code de détresse
--      sessions_code                mode de chaque session, donné par le dernier code tapé
--      ouvertures_detresse          historique des ouvertures en détresse
--      comptes.type accepte "factice"
--   2. en_detresse()                vraie si la session courante est en mode détresse
--   3. activer_code_detresse()      confirmée par passkey, crée aussi le compte factice
--      desactiver_code_detresse()   confirmée par passkey, garde l'historique
--   4. code_demande() et ouvrir_avec_code()
--   5. Règles de lecture             le faux compte en détresse, le vrai sinon
--   6. virements_entrants() et virements_a_approuver() ne renvoient rien en détresse
--   7. utiliser_confirmation() et utiliser_confirmation_signee() échouent en détresse
--   8. transferer_entre_comptes()   jamais entre un compte factice et un vrai compte
--   9. Déclencheurs                  comptes, cartes, virements et passkeys
--
-- Règles
--   - Les deux codes font 6 chiffres et sont différents. La base ne garde que leur empreinte bcrypt.
--   - Les deux codes donnent exactement la même réponse.
--   - Après 5 codes faux, l'ouverture est bloquée 15 minutes.
--   - En détresse, toute opération sensible échoue avec un message banal.
--   - Aucune nouvelle passkey pendant 24 heures après une ouverture en détresse.
--
-- Pour changer le SQL, créer une nouvelle migration.

-- pgcrypto fournit crypt() et gen_salt() pour les empreintes bcrypt
create extension if not exists pgcrypto with schema extensions;

-- 1. Tables

-- Une ligne par client qui a activé ses codes.
-- essais_rates compte les codes faux depuis le dernier bon code.
create table public.codes_ouverture (
    client_id          uuid        primary key references public.clients (id) on delete cascade,
    empreinte_habituel text        not null,
    empreinte_detresse text        not null,
    date_activation    timestamptz not null default now(),
    essais_rates       int         not null default 0,
    date_blocage       timestamptz
);

-- Mode de chaque session Supabase, donné par le dernier code tapé dans cette session.
create table public.sessions_code (
    session_id  uuid        primary key,
    client_id   uuid        not null references public.clients (id) on delete cascade,
    mode        text        not null check (mode in ('normal', 'detresse')),
    date_code   timestamptz not null default now()
);
create index sessions_code_client_id_idx on public.sessions_code (client_id);

-- Historique des ouvertures en détresse. appareil garde l'en-tête user-agent.
create table public.ouvertures_detresse (
    id         uuid        primary key default gen_random_uuid(),
    client_id  uuid        not null references public.clients (id) on delete cascade,
    date       timestamptz not null default now(),
    appareil   text        not null default '' check (char_length(appareil) <= 300)
);
create index ouvertures_detresse_client_id_idx on public.ouvertures_detresse (client_id);

alter table public.comptes drop constraint comptes_type_check;
alter table public.comptes add constraint comptes_type_check
    check (type in ('cheque', 'epargne', 'coffre', 'factice'));

alter table public.codes_ouverture     enable row level security;
alter table public.sessions_code       enable row level security;
alter table public.ouvertures_detresse enable row level security;

-- Les empreintes ne quittent jamais la base, même pour leur propriétaire
revoke select on public.codes_ouverture from public, anon, authenticated;
grant select (client_id, date_activation) on public.codes_ouverture to authenticated;

-- 2. Mode de la session courante
-- auth.jwt() donne l'identifiant de la session Supabase, propre à chaque connexion.
create function public.en_detresse()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1 from public.sessions_code
        where session_id = nullif(auth.jwt() ->> 'session_id', '')::uuid
          and client_id = auth.uid()
          and mode = 'detresse'
    );
$$;

-- 3. Activer et désactiver les codes, avec la passkey ("code-detresse")
-- Les détails signés ne contiennent jamais les codes.
-- Le compte factice est créé une seule fois, avec un mois d'opérations crédibles.
create function public.activer_code_detresse(
    id_confirmation uuid,
    code_habituel text,
    code_detresse text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    cheque  uuid;
    epargne uuid;
begin
    if coalesce(code_habituel, '') !~ '^[0-9]{6}$' or coalesce(code_detresse, '') !~ '^[0-9]{6}$' then
        raise exception 'Chaque code doit compter 6 chiffres.';
    end if;
    if code_habituel = code_detresse then
        raise exception 'Les deux codes doivent être différents.';
    end if;
    if not public.utiliser_confirmation(id_confirmation, 'code-detresse') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    insert into public.codes_ouverture (client_id, empreinte_habituel, empreinte_detresse)
    values (
        auth.uid(),
        extensions.crypt(code_habituel, extensions.gen_salt('bf')),
        extensions.crypt(code_detresse, extensions.gen_salt('bf'))
    )
    on conflict (client_id) do update
    set empreinte_habituel = excluded.empreinte_habituel,
        empreinte_detresse = excluded.empreinte_detresse,
        date_activation = now(),
        essais_rates = 0,
        date_blocage = null;

    -- Le compte factice existe déjà si les codes ont été changés
    if exists (select 1 from public.comptes where client_id = auth.uid() and type = 'factice') then
        return;
    end if;

    insert into public.comptes (client_id, type, nom) values (auth.uid(), 'factice', 'Compte chèques')
        returning id into cheque;
    insert into public.comptes (client_id, type, nom) values (auth.uid(), 'factice', 'Compte épargne')
        returning id into epargne;

    -- Montants en cents, le compte chèques finit à 37,12 $
    insert into public.operations (compte_id, libelle, montant_cents, categorie, date_operation) values
        (cheque,  'Solde reporté (démo)',       2140, 'Ouverture',    now() - interval '30 days'),
        (cheque,  'Paie',                     148735, 'Revenu',       now() - interval '28 days'),
        (cheque,  'Loyer',                    -89500, 'Logement',     now() - interval '27 days'),
        (cheque,  'Épicerie',                 -15642, 'Alimentation', now() - interval '24 days'),
        (cheque,  'Électricité',               -8412, 'Factures',     now() - interval '21 days'),
        (cheque,  'Internet',                  -6499, 'Factures',     now() - interval '19 days'),
        (cheque,  'Épicerie',                  -9686, 'Alimentation', now() - interval '15 days'),
        (cheque,  'Forfait cellulaire',        -5500, 'Factures',     now() - interval '12 days'),
        (cheque,  'Essence',                   -6215, 'Transport',    now() - interval '9 days'),
        (cheque,  'Pharmacie',                 -1874, 'Santé',        now() - interval '6 days'),
        (cheque,  'Restaurant',                -3260, 'Loisirs',      now() - interval '3 days'),
        (cheque,  'Café',                       -575, 'Alimentation', now() - interval '1 day'),
        (epargne, 'Solde reporté (démo)',       1500, 'Ouverture',    now() - interval '30 days'),
        (epargne, 'Intérêts',                      3, 'Revenu',       now() - interval '1 day');

    insert into public.cartes (compte_id, numero)
    values (cheque, public.generer_numero_carte());
end;
$$;

-- On retire les codes, le compte factice et les sessions, mais on garde l'historique
create function public.desactiver_code_detresse(id_confirmation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
    if not public.utiliser_confirmation(id_confirmation, 'code-detresse') then
        raise exception 'Confirmation par passkey requise.';
    end if;

    delete from public.codes_ouverture where client_id = auth.uid();
    if not found then
        raise exception 'Aucun code n''est activé.';
    end if;
    delete from public.comptes where client_id = auth.uid() and type = 'factice';
    delete from public.sessions_code where client_id = auth.uid();
end;
$$;

-- 4. Écran du code
-- Vraie si le client a activé ses codes, quel que soit le mode de la session.
create function public.code_demande()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (select 1 from public.codes_ouverture where client_id = auth.uid());
$$;

-- Ouvre la session avec un code et renvoie null, ou le message d'erreur.
-- On renvoie le message au lieu de lever une erreur, sinon le compteur d'essais serait annulé.
-- Les deux empreintes sont toujours calculées, pour que les deux codes prennent le même temps.
create function public.ouvrir_avec_code(code text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
    ligne    public.codes_ouverture;
    session  uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
    habituel boolean;
    detresse boolean;
begin
    select * into ligne from public.codes_ouverture where client_id = auth.uid() for update;
    if not found or session is null then
        return 'Code incorrect.';
    end if;
    if ligne.date_blocage > now() then
        return 'Trop d''essais. Réessayez dans 15 minutes.';
    end if;

    habituel := ligne.empreinte_habituel = extensions.crypt(coalesce(code, ''), ligne.empreinte_habituel);
    detresse := ligne.empreinte_detresse = extensions.crypt(coalesce(code, ''), ligne.empreinte_detresse);

    if not (habituel or detresse) then
        -- Au 5e code faux, on bloque 15 minutes et on remet le compteur à zéro
        update public.codes_ouverture
        set essais_rates = case when essais_rates + 1 >= 5 then 0 else essais_rates + 1 end,
            date_blocage = case when essais_rates + 1 >= 5 then now() + interval '15 minutes' end
        where client_id = auth.uid();
        if ligne.essais_rates + 1 >= 5 then
            return 'Trop d''essais. Réessayez dans 15 minutes.';
        end if;
        return 'Code incorrect.';
    end if;

    update public.codes_ouverture
    set essais_rates = 0, date_blocage = null
    where client_id = auth.uid();

    insert into public.sessions_code (session_id, client_id, mode)
    values (session, auth.uid(), case when detresse then 'detresse' else 'normal' end)
    on conflict (session_id) do update
    set mode = excluded.mode, date_code = now()
    where public.sessions_code.client_id = auth.uid();

    if detresse then
        insert into public.ouvertures_detresse (client_id, appareil)
        values (
            auth.uid(),
            left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300)
        );
    end if;
    return null;
end;
$$;

-- 5. Règles de lecture
-- En détresse, une session ne voit que les comptes factices. Une autre session ne les voit jamais.
-- Les opérations, les cartes, les virements et les retraits suivent, car leurs règles passent par comptes.
alter policy "Un client lit ses propres comptes" on public.comptes
    using ((select auth.uid()) = client_id and (type = 'factice') = (select public.en_detresse()));

-- Rien de visible en détresse pour les demandes et l'ange gardien
alter policy "Un client lit les demandes qu'il a envoyées ou reçues" on public.demandes_argent
    using ((select auth.uid()) in (auteur_id, destinataire_id) and not (select public.en_detresse()));

alter policy "Un client lit son ange gardien et ceux qu'il protège" on public.anges_gardiens
    using ((select auth.uid()) in (client_id, ange_id) and not (select public.en_detresse()));

-- Les nouvelles tables se lisent par leur propriétaire, jamais en détresse
create policy "Un client lit la date de ses codes"
    on public.codes_ouverture for select to authenticated
    using ((select auth.uid()) = client_id and not (select public.en_detresse()));

create policy "Un client lit ses sessions ouvertes par code"
    on public.sessions_code for select to authenticated
    using ((select auth.uid()) = client_id and not (select public.en_detresse()));

create policy "Un client lit ses ouvertures en détresse"
    on public.ouvertures_detresse for select to authenticated
    using ((select auth.uid()) = client_id and not (select public.en_detresse()));

-- 6. Virements visibles par le bénéficiaire et l'ange gardien
-- Même fonction qu'avant (20261207010000_virements_entrants.sql), vide en détresse.
create or replace function public.virements_entrants()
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
      and not public.en_detresse()
    order by v.date_execution;
$$;

-- Même fonction qu'avant (20261211000000_ange_gardien.sql), vide en détresse.
create or replace function public.virements_a_approuver()
returns table (
    id            uuid,
    auteur        text,
    beneficiaire  text,
    montant_cents bigint,
    motif         text,
    date_creation timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
    select v.id, a.prenom || ' ' || a.nom, b.prenom || ' ' || b.nom,
           v.montant_cents, v.motif, v.date_creation
    from public.virements v
    join public.comptes c on c.id = v.compte_id
    join public.anges_gardiens g on g.client_id = c.client_id
    join public.clients a on a.id = c.client_id
    join public.clients b on b.id = v.beneficiaire_id
    where g.ange_id = auth.uid()
      and v.statut = 'en_attente'
      and v.approbation = 'en_attente'
      and not public.en_detresse()
    order by v.date_creation;
$$;

-- 7. Confirmations
-- Mêmes fonctions qu'avant (20261204000000_confirmations.sql et 20261205010000_demandes_argent.sql).
-- En détresse, toute opération sensible échoue avec un message banal.
create or replace function public.utiliser_confirmation(id_confirmation uuid, nom_operation text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    delete from public.confirmations
    where id = id_confirmation
      and client_id = auth.uid()
      and operation = nom_operation
      and date_expiration > now();
    return found;
end;
$$;

create or replace function public.utiliser_confirmation_signee(
    id_confirmation uuid,
    nom_operation text,
    details_signes jsonb
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;

    delete from public.confirmations
    where id = id_confirmation
      and client_id = auth.uid()
      and operation = nom_operation
      and details = details_signes
      and date_expiration > now();
    return found;
end;
$$;

-- 8. Transferts entre ses propres comptes
-- Même fonction qu'avant (20261219010000_coffre.sql), avec le refus d'un transfert
-- entre un compte factice et un vrai compte, qui mélangerait le faux argent et le vrai.
create or replace function public.transferer_entre_comptes(
    compte_source uuid,
    compte_destination uuid,
    montant bigint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
    disponible bigint;
begin
    if montant is null or montant <= 0 then
        raise exception 'Le montant doit être positif.';
    end if;

    if compte_source = compte_destination then
        raise exception 'Choisissez deux comptes différents.';
    end if;

    if (select count(*) from public.comptes
        where id in (compte_source, compte_destination) and client_id = auth.uid()) <> 2 then
        raise exception 'Compte introuvable.';
    end if;

    -- L'argent d'un coffre ne sort que par une demande de retrait, avec son délai
    if exists (select 1 from public.comptes where id = compte_source and type = 'coffre') then
        raise exception 'L''argent d''un coffre sort seulement par une demande de retrait.';
    end if;

    -- Un compte factice et un vrai compte ne s'échangent jamais d'argent
    if (select count(distinct type = 'factice') from public.comptes
        where id in (compte_source, compte_destination)) <> 1 then
        raise exception 'Compte introuvable.';
    end if;

    -- "for update" verrouille le compte source, comme dans creer_virement().
    perform 1 from public.comptes where id = compte_source for update;

    -- Disponible = solde moins les virements en attente, comme dans creer_virement().
    select coalesce((select sum(montant_cents) from public.operations where compte_id = compte_source), 0)
         - coalesce((select sum(montant_cents) from public.virements
                     where compte_id = compte_source and statut = 'en_attente'), 0)
      into disponible;
    if montant > disponible then
        raise exception 'Solde insuffisant.';
    end if;

    insert into public.operations (compte_id, libelle, montant_cents, categorie)
    select compte_source, 'Transfert vers ' || nom, -montant, 'Transfert'
    from public.comptes where id = compte_destination;

    insert into public.operations (compte_id, libelle, montant_cents, categorie)
    select compte_destination, 'Transfert depuis ' || nom, montant, 'Transfert'
    from public.comptes where id = compte_source;
end;
$$;

-- 9. Déclencheurs
-- Ils couvrent les fonctions existantes sans les réécrire, avec le même message banal.

-- Aucun compte ni aucune carte ne se crée en détresse, et aucune carte n'y change de compte
create function public.refuser_creation_detresse()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if public.en_detresse() then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;
    return new;
end;
$$;

revoke execute on function public.refuser_creation_detresse() from public, anon, authenticated;

create trigger compte_detresse
    before insert on public.comptes
    for each row execute function public.refuser_creation_detresse();

create trigger carte_detresse
    before insert or update of compte_id on public.cartes
    for each row execute function public.refuser_creation_detresse();

-- Aucun virement ne part d'un compte factice
create function public.refuser_virement_factice()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (select 1 from public.comptes where id = new.compte_id and type = 'factice') then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;
    return new;
end;
$$;

revoke execute on function public.refuser_virement_factice() from public, anon, authenticated;

create trigger virement_factice
    before insert on public.virements
    for each row execute function public.refuser_virement_factice();

-- Aucune nouvelle passkey pendant 24 heures après une ouverture en détresse
-- L'ajout passe par la fonction Edge, qui ne connaît pas le mode de la session
create function public.refuser_passkey_apres_detresse()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    if exists (
        select 1 from public.ouvertures_detresse
        where client_id = new.client_id
          and date > now() - interval '24 hours'
    ) then
        raise exception 'Service indisponible. Réessayez dans un instant.';
    end if;
    return new;
end;
$$;

revoke execute on function public.refuser_passkey_apres_detresse() from public, anon, authenticated;

create trigger passkey_apres_detresse
    before insert on public.passkeys
    for each row execute function public.refuser_passkey_apres_detresse();

-- Réservées aux clients connectés.
-- en_detresse() est appelée par les règles de lecture, avec les droits du client.
revoke execute on function public.en_detresse() from public, anon;
grant execute on function public.en_detresse() to authenticated;
revoke execute on function public.activer_code_detresse(uuid, text, text) from public, anon;
grant execute on function public.activer_code_detresse(uuid, text, text) to authenticated;
revoke execute on function public.desactiver_code_detresse(uuid) from public, anon;
grant execute on function public.desactiver_code_detresse(uuid) to authenticated;
revoke execute on function public.code_demande() from public, anon;
grant execute on function public.code_demande() to authenticated;
revoke execute on function public.ouvrir_avec_code(text) from public, anon;
grant execute on function public.ouvrir_avec_code(text) to authenticated;
