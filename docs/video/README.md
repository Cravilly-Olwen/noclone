# Vidéo de présentation de Noclone

Ces scripts génèrent la vidéo de 10 minutes du projet libre (8WEB101, groupe 11), sans logiciel de montage. Chaque image est dessinée en Python puis encodée avec ffmpeg.

La vidéo finale est jointe à la [version 1.0.0 du dépôt](https://github.com/Cravilly-Olwen/noclone/releases/tag/v1.0.0), et on peut la [télécharger directement](https://github.com/Cravilly-Olwen/noclone/releases/download/v1.0.0/noclone-video-10min.mp4).

## Les scripts

| Fichier | Rôle |
|---|---|
| `filmer.mjs`, `filmer2.mjs` | Filment le vrai site image par image avec Playwright, en avançant l'horloge de la page de 33,3 ms entre deux captures |
| `billet_hd.mjs`, `pleine_page.mjs` | Captures du billet et des pages entières |
| `pub2.py` | Outils de dessin de la pub (ordinateur et téléphone en perspective, textes, fond, mosaïque) |
| `pub3.py` | La pub de 84,3 s, calée sur le tempo de « Morocco » (117 BPM) |
| `video.py` | La présentation, calée sur les audios de chaque membre, avec les preuves (captures GitHub et extraits du vrai code lus avec `git show`) |
| `assembler.sh` | Colle la pub devant la présentation et ajoute le son |
| `specificite_jeremy.py` | Le deuxième moment clé de Jeremy, le commit 439c38c, inséré après sa scène 07 |

## Refaire la vidéo

1. Lancer le site en local sur le port 3300 (`npm run build` puis `npx next start -p 3300`).
2. Filmer le site avec `node filmer.mjs`, `node filmer2.mjs`, `node billet_hd.mjs` et `node pleine_page.mjs`.
3. Rendre la pub avec `python3 pub3.py rendu`.
4. Rendre la présentation avec `python3 video.py rendu`.
5. Assembler avec `sh assembler.sh`.

Il faut Python 3 avec numpy, opencv-python et Pillow, Node avec Playwright, et ffmpeg.

## Le deuxième moment clé de Jeremy

Cette scène a été ajoutée après coup, entre la scène 07 de Jeremy sur le test d'utilisabilité et la scène 08 d'Olwen. Elle présente le commit 439c38c, qui oblige les virements et le paiement des demandes à passer par une confirmation signée par la passkey. On a seulement retiré la dernière phrase de la scène 07, « Je laisse la parole désormais à Olwen », qui n'était plus vraie.

`specificite_jeremy.py` importe les fonctions de `video.py` et dessine la scène sur le modèle de celle d'Olwen. Elle a un plan par paragraphe de la voix, calé sur ses deux silences. Le premier plan montre le titre, la page du commit sur GitHub et une liste avant et après. Le deuxième montre l'extrait de la migration lu avec `git show` sur 439c38c. Le troisième montre le test qui change le montant signé, lu sur `main`, puis le titre final. Le bandeau est affiché dès la première image. La barre de progression avance doucement de 1008 pixels, sa largeur à la coupe, à 1017 pixels, sa largeur au début de la scène d'Olwen. Elle ne fait donc aucun saut aux deux jonctions.

1. Mettre la voix dans `audios/jeremy_specificite_2.m4a`, les polices TTF dans `polices/` et la capture du commit dans `preuves/commit_439c38c.png`.
2. Rendre la scène avec `python3 specificite_jeremy.py rendu`. L'image utilise les réglages de `rendre_scene`, et le son la même chaîne que `son_scene`, coupée à la durée exacte de la scène.
3. Insérer la scène avec `python3 specificite_jeremy.py assembler` suivi du chemin de la vidéo de la version 1.0.0. Le résultat est écrit dans `rendu/noclone-video-10min.mp4`.

La scène d'Olwen commence à l'image 14836, soit 494,533 s. La phrase retirée va de l'image 14735, soit 491,167 s, à cette image. Elle tombe dans le silence qui suit « ce sont nos deux prochaines améliorations », et l'écran y reste fixe. La nouvelle scène prend sa place et dure 42,8 s. La vidéo s'allonge donc de 39,4 s. Le son est décodé en entier, celui de la scène est inséré au même instant, puis tout est encodé une seule fois en AAC à 160 kb/s.

L'image est réencodée une seule fois avec les réglages de `rendre_scene`. La coupe à l'image 14735 ne tombe pas sur une image clé, et le PPS de la scène différait de celui de l'original, car la version de libx264 n'était plus celle du rendu d'origine.

On a vérifié la durée, le décodage complet et la synchronisation aux deux jonctions. Le son et l'image d'avant la coupe et de la scène d'Olwen correspondent à l'original, décalés de 39,4 s pour la suite.

## Ce qui n'est pas dans le dépôt

Les audios de l'équipe (`audios/`), les images filmées (`site/`, `captures/`, `preuves/`), les polices converties en TTF (`polices/`), `billet_seul.png`, le morceau et les vidéos rendues. Le fichier `.gitignore` de ce dossier les écarte.

## Musique

« Morocco », beat afro gratuit publié sur YouTube (https://www.youtube.com/watch?v=alByNYR0GcM).
