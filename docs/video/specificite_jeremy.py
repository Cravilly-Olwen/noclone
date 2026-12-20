"""Deuxième moment clé de Jeremy, le commit 439c38c, ajouté après sa scène 07.

La scène reprend les fonctions de video.py. Elle remplace la phrase qui passait la parole à Olwen
à la fin de la scène 07 et se place juste avant la scène 08 d'Olwen.
python3 specificite_jeremy.py images rend trois images fixes pour vérifier la mise en page.
python3 specificite_jeremy.py rendu rend la scène et son son dans scenes/.
python3 specificite_jeremy.py assembler VIDEO insère la scène dans VIDEO et écrit rendu/noclone-video-10min.mp4.
"""
import os
import subprocess
import sys

from PIL import Image

import video as v

ICI = v.ICI
VOIX = f"{v.AUDIOS}/jeremy_specificite_2.m4a"
SCENE_MP4 = f"{ICI}/scenes/07b_jeremy_specificite.mp4"
SCENE_WAV = f"{ICI}/scenes/07b_jeremy_specificite.wav"
SORTIE = f"{ICI}/rendu/noclone-video-10min.mp4"

# Mesures faites sur la vidéo de la version 1.0.0
# La scène d'Olwen commence à l'image 14836, qui est une image clé
IMAGE_INSERTION = 14836
# La phrase « Je laisse la parole désormais à Olwen » commence vers l'image 14737
# On coupe donc la fin de la scène 07 à partir de l'image 14735, dans le silence qui précède
IMAGE_COUPE = 14735
# La barre rouge mesure 1008 pixels à la coupe et 1017 pixels au début de la scène d'Olwen
BARRE_DEBUT = 1008
BARRE = 1017

# La voix est coupée après la dernière phrase, et la scène dure la voix plus 0,5 s
FIN_VOIX = 42.30
DUREE = FIN_VOIX + 0.5
IMAGES = int(round(DUREE * v.FPS))


def storyboard():
    capture = v.capture(f"{v.PREUVES}/commit_439c38c.png")
    migration = "supabase/migrations/20261219000000_confirmation_virements.sql"
    test = "tests/virements.spec.ts"
    code_migration = v.sprite_code(
        # Le chemin du fichier prend toute la largeur, on laisse donc l'en-tête sans mention
        migration, None,
        v.lignes_code(migration, [(71, 83)], {71, 75, 76, 77}, ref="439c38c"), "sql")
    code_test = v.sprite_code(
        test, "version actuelle sur main",
        v.lignes_code(test, [(230, 237), (242, 247)], {235, 247}, ref="main"), "ts")
    # Un plan par paragraphe, calé sur les deux silences de la voix (15,6 s et 29,2 s)
    return v.Scene("07b_jeremy_specificite", IMAGES / v.FPS, [
        (0.3, v.titre("Deuxième moment clé", "Le commit 439c38c, 19 décembre 2026")),
        (3.4, v.preuve(capture, "Sur GitHub, le commit 439c38c")),
        (6.1, v.liste_coloree("Commit 439c38c, 19 décembre", [
            ("Avant : ajouter une carte demandait la passkey, mais pas envoyer un virement", v.ATTENUE, v.ATTENUE),
            ("Après : envoyer de l’argent demande une confirmation signée par la passkey", v.ROUGE, v.ENCRE)],
            [1.0, 5.9])),
        (16.9, v.preuve(code_migration, "Dans la base, le virement doit correspondre aux détails signés par la passkey")),
        (29.5, v.preuve(code_test, "Le test rejoue l’attaque sur le site en ligne")),
        (39.55, v.titre("La base de données a le dernier mot", "Même en contournant le site")),
    ], ("Jeremy Girard", "Spécificité"), VOIX)


def image(sc, fond_img, t):
    """Comme rendre_scene, mais le bandeau est là dès la première image et la barre va de la coupe à Olwen."""
    frame = fond_img.copy()
    vus, _ = sc.etat(t)
    for s, x, y, a in vus:
        v.coller(frame, s, x, y, a)
    v.coller(frame, sc.bandeau, 44, 628, 1.0)
    frame[v.H - 4 : v.H, :] = (34, 34, 34)
    # La barre avance sans saut entre la largeur à la coupe et celle du début de la scène d'Olwen
    barre = int(round(BARRE_DEBUT + (BARRE - BARRE_DEBUT) * t / (IMAGES / v.FPS)))
    frame[v.H - 4 : v.H, :barre] = (227, 36, 26)
    return frame


def rendre(sc):
    # Mêmes réglages d'encodage que rendre_scene dans video.py
    tmp = SCENE_MP4.replace(".mp4", ".tmp.mp4")
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{v.W}x{v.H}", "-r", str(v.FPS),
         "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", tmp],
        stdin=subprocess.PIPE)
    fond_img = v.fond()
    for i in range(IMAGES):
        proc.stdin.write(image(sc, fond_img, i / v.FPS).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit("ffmpeg a échoué pour la scène")
    os.replace(tmp, SCENE_MP4)


def son():
    # Même chaîne que son_scene, et le son dure exactement le nombre d'images divisé par 30
    filtre = (f"atrim=0:{FIN_VOIX},asetpts=N/SR/TB,afade=t=out:st={FIN_VOIX - 0.05:.2f}:d=0.05,"
              "aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,"
              f"apad,atrim=end_sample={IMAGES * 48000 // v.FPS},aformat=channel_layouts=stereo")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", VOIX, "-vn", "-af", filtre, "-ar", "48000",
                    "-c:a", "pcm_s16le", SCENE_WAV], check=True)


def assembler(video):
    debut = IMAGE_COUPE / v.FPS
    os.makedirs(os.path.dirname(SORTIE), exist_ok=True)
    # La coupe dans la scène 07 ne tombe pas sur une image clé, on réencode donc l'image une seule fois
    image_filtre = (f"[0:v]trim=end_frame={IMAGE_COUPE},setpts=PTS-STARTPTS[x];[2:v]setpts=PTS-STARTPTS[y];"
                    f"[0:v]trim=start_frame={IMAGE_INSERTION},setpts=PTS-STARTPTS[z];"
                    "[x][y][z]concat=n=3:v=1:a=0[w]")
    # On décode tout le son, on insère celui de la scène au même instant, puis on encode une seule fois
    son_filtre = (f"[0:a]atrim=end_sample={IMAGE_COUPE * 48000 // v.FPS},asetpts=N/SR/TB[a];"
                  f"[1:a]aformat=sample_rates=48000:channel_layouts=stereo[b];"
                  f"[0:a]atrim=start_sample={IMAGE_INSERTION * 48000 // v.FPS},asetpts=N/SR/TB[c];"
                  "[a][b][c]concat=n=3:v=0:a=1[o]")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", video, "-i", SCENE_WAV, "-i", SCENE_MP4,
                    "-filter_complex", f"{image_filtre};{son_filtre}", "-map", "[w]", "-map", "[o]",
                    "-r", str(v.FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", SORTIE], check=True)
    print(f"insertion à {debut:.3f} s, scène de {IMAGES / v.FPS:.3f} s, {SORTIE}")


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "images"
    sc = storyboard()
    if mode == "images":
        fond_img = v.fond()
        for t in (5.0, 24.0, 36.0):
            Image.fromarray(image(sc, fond_img, t)).save(f"{ICI}/verif_07b_{t:04.1f}.png")
    elif mode == "rendu":
        os.makedirs(f"{ICI}/scenes", exist_ok=True)
        rendre(sc)
        son()
        print(f"scène prête, {IMAGES} images, {IMAGES / v.FPS:.3f} s")
    elif mode == "assembler":
        assembler(sys.argv[2])


if __name__ == "__main__":
    main()
