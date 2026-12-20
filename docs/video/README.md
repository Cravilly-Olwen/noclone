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

## Refaire la vidéo

1. Lancer le site en local sur le port 3300 (`npm run build` puis `npx next start -p 3300`).
2. Filmer le site avec `node filmer.mjs`, `node filmer2.mjs`, `node billet_hd.mjs` et `node pleine_page.mjs`.
3. Rendre la pub avec `python3 pub3.py rendu`.
4. Rendre la présentation avec `python3 video.py rendu`.
5. Assembler avec `sh assembler.sh`.

Il faut Python 3 avec numpy, opencv-python et Pillow, Node avec Playwright, et ffmpeg.

## Ce qui n'est pas dans le dépôt

Les audios de l'équipe (`audios/`), les images filmées (`site/`, `captures/`, `preuves/`), les polices converties en TTF (`polices/`), `billet_seul.png`, le morceau et les vidéos rendues. Le fichier `.gitignore` de ce dossier les écarte.

## Musique

« Morocco », beat afro gratuit publié sur YouTube (https://www.youtube.com/watch?v=alByNYR0GcM).
