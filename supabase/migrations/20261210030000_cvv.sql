-- Code CVV des cartes
-- 3 chiffres au hasard, comme au dos d'une vraie carte.
-- Une vraie banque n'a pas le droit de le garder en clair (norme PCI DSS) : ici, la carte
-- est fictive, le code sert seulement à l'affichage.
-- random() est réévalué pour chaque ligne : chaque carte existante reçoit son propre code,
-- et les nouvelles cartes (déclencheur, ajouter_carte) en reçoivent un automatiquement.
alter table public.cartes
    add column cvv text not null
        default lpad(floor(random() * 1000)::int::text, 3, '0')
        check (cvv ~ '^[0-9]{3}$');
