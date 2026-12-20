"""Présentation de la vidéo Noclone en motion design.

Chaque scène est rendue en un fichier MP4 (images brutes envoyées à ffmpeg),
puis les scènes sont jointes et le son est ajouté.
python3 video.py images rend quelques images fixes pour vérifier la mise en page.
python3 video.py rendu rend la vidéo complète.
"""
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H, FPS = 1280, 720, 30
ICI = os.path.dirname(os.path.abspath(__file__))
AUDIOS = f"{ICI}/audios"
POL = f"{ICI}/polices"

ENCRE = (234, 231, 224)
ATTENUE = (161, 158, 151)
ROUGE = (255, 91, 77)
ROSE = (255, 224, 224)


def police(nom, taille):
    fichiers = {
        "serif": "stix-two-text-latin-400-normal.ttf",
        "serif_it": "stix-two-text-latin-400-italic.ttf",
        "sans": "geist-latin-400-normal.ttf",
        "sans_m": "geist-latin-500-normal.ttf",
    }
    return ImageFont.truetype(f"{POL}/{fichiers[nom]}", taille)


# ---------------------------------------------------------------------------
# Sprites du texte, des images et des boîtes, chacun en RGBA uint8
# ---------------------------------------------------------------------------

def couper_lignes(txt, f, maxw):
    mots, lignes, cour = txt.split(" "), [], ""
    for m in mots:
        essai = (cour + " " + m).strip()
        if f.getlength(essai) <= maxw or not cour:
            cour = essai
        else:
            lignes.append(cour)
            cour = m
    lignes.append(cour)
    return lignes


def sprite_texte(txt, nom, taille, couleur=ENCRE, lueur=None, maxw=1000, centre=True, interligne=1.12):
    f = police(nom, taille)
    lignes = couper_lignes(txt, f, maxw)
    asc, desc = f.getmetrics()
    hl = int((asc + desc) * interligne)
    larg = int(max(f.getlength(l) for l in lignes)) + 2
    marge = 30 if lueur else 4
    w, h = larg + 2 * marge, hl * len(lignes) + 2 * marge
    masque = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(masque)
    for i, l in enumerate(lignes):
        x = marge + ((larg - f.getlength(l)) / 2 if centre else 0)
        d.text((x, marge + i * hl), l, font=f, fill=255)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if lueur:
        couleur_lueur, force, rayon = lueur
        flou = masque.filter(ImageFilter.GaussianBlur(rayon))
        flou = flou.point(lambda v: int(min(255, v * force)))
        calque = Image.new("RGBA", (w, h), couleur_lueur + (0,))
        calque.putalpha(flou)
        out = Image.alpha_composite(out, calque)
    calque = Image.new("RGBA", (w, h), couleur + (0,))
    calque.putalpha(masque)
    out = Image.alpha_composite(out, calque)
    return np.array(out)


def lueur_blanche(force=0.9):
    return ((255, 255, 255), force, 9)


def sprite_image(chemin, largeur, rayon=14):
    im = Image.open(chemin).convert("RGB")
    hauteur = int(im.height * largeur / im.width)
    im = im.resize((largeur, hauteur), Image.LANCZOS)
    marge = 24
    out = Image.new("RGBA", (largeur + 2 * marge, hauteur + 2 * marge), (0, 0, 0, 0))
    ombre = Image.new("L", out.size, 0)
    ImageDraw.Draw(ombre).rounded_rectangle([marge, marge + 10, marge + largeur, marge + hauteur + 10], rayon, fill=170)
    ombre = ombre.filter(ImageFilter.GaussianBlur(14))
    noir = Image.new("RGBA", out.size, (0, 0, 0, 0))
    noir.putalpha(ombre)
    out = Image.alpha_composite(out, noir)
    masque = Image.new("L", (largeur, hauteur), 0)
    ImageDraw.Draw(masque).rounded_rectangle([0, 0, largeur - 1, hauteur - 1], rayon, fill=255)
    im_rgba = im.convert("RGBA")
    im_rgba.putalpha(masque)
    out.alpha_composite(im_rgba, (marge, marge))
    ImageDraw.Draw(out).rounded_rectangle([marge, marge, marge + largeur - 1, marge + hauteur - 1], rayon, outline=(255, 255, 255, 46), width=1)
    return np.array(out)


def sprite_boite(haut, bas=None, largeur=250, hauteur=None, accent=False, taille_haut=40):
    """Carte sombre arrondie, un titre et une légende, avec une lueur rouge descendante."""
    fh = police("serif", taille_haut)
    fb = police("sans", 20)
    lignes_bas = couper_lignes(bas, fb, largeur - 36) if bas else []
    h = hauteur or (30 + taille_haut + 16 + 26 * len(lignes_bas) + 28)
    im = Image.new("RGBA", (largeur, h), (0, 0, 0, 0))
    fond = Image.new("RGBA", (largeur, h), (20, 20, 20, 235))
    lueur = Image.new("L", (largeur, h), 0)
    ImageDraw.Draw(lueur).ellipse([-largeur * 0.3, -h * 0.9, largeur * 1.3, h * 0.6], fill=90 if accent else 55)
    lueur = lueur.filter(ImageFilter.GaussianBlur(28))
    rouge = Image.new("RGBA", (largeur, h), (227, 36, 26, 0))
    rouge.putalpha(lueur)
    fond = Image.alpha_composite(fond, rouge)
    masque = Image.new("L", (largeur, h), 0)
    ImageDraw.Draw(masque).rounded_rectangle([0, 0, largeur - 1, h - 1], 14, fill=255)
    fond.putalpha(Image.fromarray(np.minimum(np.array(fond.split()[3]), np.array(masque))))
    im = Image.alpha_composite(im, fond)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, largeur - 1, h - 1], 14, outline=(255, 120, 100, 120) if accent else (255, 255, 255, 40), width=1)
    tw = fh.getlength(haut)
    d.text(((largeur - tw) / 2, 26), haut, font=fh, fill=ENCRE + (255,))
    for i, l in enumerate(lignes_bas):
        lw = fb.getlength(l)
        d.text(((largeur - lw) / 2, 26 + taille_haut + 18 + 26 * i), l, font=fb, fill=ATTENUE + (255,))
    return np.array(im)


def sprite_ligne_puce(txt, taille=28, couleur=ENCRE, puce=ROUGE, maxw=820):
    """Une ligne de liste, avec un point rouge lumineux puis le texte."""
    t = sprite_texte(txt, "sans", taille, couleur, maxw=maxw, centre=False)
    h, w = t.shape[:2]
    out = np.zeros((h, w + 30, 4), np.uint8)
    out[:, 30:] = t
    point = Image.new("RGBA", (30, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(point)
    cy = 4 + int(taille * 0.62)
    halo = Image.new("L", (30, h), 0)
    ImageDraw.Draw(halo).ellipse([4, cy - 9, 22, cy + 9], fill=150)
    halo = halo.filter(ImageFilter.GaussianBlur(4))
    rouge = Image.new("RGBA", (30, h), puce + (0,))
    rouge.putalpha(halo)
    point = Image.alpha_composite(point, rouge)
    ImageDraw.Draw(point).ellipse([9, cy - 4, 17, cy + 4], fill=puce + (255,))
    pa = np.array(point)
    out[:, :30] = pa
    return out


def sprite_trait(largeur, couleur=(255, 91, 77), epaisseur=2):
    im = Image.new("RGBA", (largeur, 12), (0, 0, 0, 0))
    ImageDraw.Draw(im).line([(0, 6), (largeur, 6)], fill=couleur + (200,), width=epaisseur)
    return np.array(im)


# ---------------------------------------------------------------------------
# Mises en page, où un "temps" (beat) est une liste d'éléments (sprite, x, y, délai)
# ---------------------------------------------------------------------------

ZONE_HAUT, ZONE_BAS = 70, 600


def empiler(blocs, ecart=18, aligne="centre", x_gauche=None, y_centre=None):
    """Empile une liste de (sprite, délai) et renvoie les éléments placés au centre de la zone."""
    hauteur = sum(b[0].shape[0] for b in blocs) + ecart * (len(blocs) - 1)
    yc = y_centre or (ZONE_HAUT + ZONE_BAS) // 2
    y = yc - hauteur // 2
    largeur_max = max(b[0].shape[1] for b in blocs)
    x0 = x_gauche if x_gauche is not None else (W - largeur_max) // 2
    elements = []
    for s, delai in blocs:
        x = (W - s.shape[1]) // 2 if aligne == "centre" else x0
        elements.append((s, x, y, delai))
        y += s.shape[0] + ecart
    return elements


def titre(principal, sous=None, taille=66, italique=False, couleur=ENCRE, delai_sous=0.35):
    blocs = [(sprite_texte(principal, "serif_it" if italique else "serif", taille, couleur, lueur_blanche(), maxw=1060), 0)]
    if sous:
        blocs.append((sprite_texte(sous, "sans", 26, ATTENUE, maxw=900), delai_sous))
    return empiler(blocs, ecart=4)


def liste(entete, lignes, delais, taille=30, sous=None):
    blocs = [(sprite_texte(entete, "serif", 48, ENCRE, lueur_blanche(), maxw=1000), 0)]
    if sous:
        blocs.append((sprite_texte(sous, "sans", 22, ATTENUE, maxw=900), 0.25))
    puces = [sprite_ligne_puce(l, taille) for l in lignes]
    largeur = max(p.shape[1] for p in puces)
    x_gauche = (W - largeur) // 2
    tete = empiler(blocs, ecart=2)
    # la liste sous le titre, alignée à gauche dans une colonne centrée
    h_tete = sum(b[0].shape[0] for b in blocs) + 2 * (len(blocs) - 1)
    h_liste = sum(p.shape[0] for p in puces) + 8 * (len(puces) - 1)
    total = h_tete + 22 + h_liste
    y = (ZONE_HAUT + ZONE_BAS) // 2 - total // 2
    elements = []
    for s, x, _, d in tete:
        elements.append((s, x, y, d))
        y += s.shape[0] + 2
    y += 20
    for p, d in zip(puces, delais):
        elements.append((p, x_gauche, y, d))
        y += p.shape[0] + 8
    return elements


def liste_coloree(entete, lignes, delais, taille=30):
    """Lignes (texte, couleur_puce, couleur_texte)."""
    blocs = [(sprite_texte(entete, "serif", 48, ENCRE, lueur_blanche(), maxw=1000), 0)]
    puces = [sprite_ligne_puce(t, taille, ct, cp) for t, cp, ct in lignes]
    largeur = max(p.shape[1] for p in puces)
    x_gauche = (W - largeur) // 2
    h_tete = blocs[0][0].shape[0]
    h_liste = sum(p.shape[0] for p in puces) + 8 * (len(puces) - 1)
    y = (ZONE_HAUT + ZONE_BAS) // 2 - (h_tete + 22 + h_liste) // 2
    elements = [(blocs[0][0], (W - blocs[0][0].shape[1]) // 2, y, 0)]
    y += h_tete + 20
    for p, d in zip(puces, delais):
        elements.append((p, x_gauche, y, d))
        y += p.shape[0] + 8
    return elements


def chiffre(grand, legende, sous=None, couleur=ENCRE):
    blocs = [(sprite_texte(grand, "serif", 150, couleur, ((255, 120, 100), 1.0, 14), maxw=1100), 0),
             (sprite_texte(legende, "sans_m", 30, ENCRE, maxw=900), 0.3)]
    if sous:
        blocs.append((sprite_texte(sous, "sans", 22, ATTENUE, maxw=900), 0.55))
    return empiler(blocs, ecart=0)


def rangee(entete, boites, delais, ecart=26, trait=False, sous=None):
    """Titre puis boîtes côte à côte ; avec trait, des liaisons rouges entre les boîtes."""
    tete = [(sprite_texte(entete, "serif", 46, ENCRE, lueur_blanche(), maxw=1100), 0)]
    if sous:
        tete.append((sprite_texte(sous, "sans", 22, ATTENUE, maxw=1000), 0.25))
    h_tete = sum(t[0].shape[0] for t in tete)
    hb = max(b.shape[0] for b in boites)
    largeur = sum(b.shape[1] for b in boites) + ecart * (len(boites) - 1)
    y = (ZONE_HAUT + ZONE_BAS) // 2 - (h_tete + 30 + hb) // 2
    elements = []
    for s, d in tete:
        elements.append((s, (W - s.shape[1]) // 2, y, d))
        y += s.shape[0]
    y += 30
    x = (W - largeur) // 2
    for i, (b, d) in enumerate(zip(boites, delais)):
        if trait and i > 0:
            t = sprite_trait(ecart)
            elements.append((t, x - ecart, y + hb // 2 - 6, d - 0.1))
        elements.append((b, x, y + (hb - b.shape[0]) // 2, d))
        x += b.shape[1] + ecart
    return elements


def image(chemin, legende=None, largeur=780):
    blocs = [(sprite_image(chemin, largeur), 0)]
    if legende:
        blocs.append((sprite_texte(legende, "sans", 24, ATTENUE, maxw=900), 0.4))
    return empiler(blocs, ecart=0)


# ---------------------------------------------------------------------------
# Preuves, avec les captures d'écran, les extraits du vrai code du dépôt et les commits
# ---------------------------------------------------------------------------

REPO = os.path.abspath(os.path.join(ICI, "..", ".."))
PREUVES = f"{ICI}/preuves"
MONO = f"{POL}/geist-mono-latin-400-normal.ttf"
COUL_CHAINE = (240, 170, 150)
MOTS_CLES = {
    "ts": {"const", "let", "await", "async", "return", "if", "export", "function", "throw", "new", "import", "from",
           "type", "try", "catch", "else"},
    "sql": {"create", "table", "policy", "alter", "enable", "row", "level", "security", "select", "from", "where",
            "using", "for", "on", "to", "not", "null", "references", "primary", "key", "insert", "into", "values", "if",
            "then", "raise", "exception", "end", "exists", "and", "or", "between", "is", "default", "check", "unique",
            "generated", "always", "as", "identity", "cascade", "delete"},
    "yml": set(),
}


def capture(chemin, max_w=1060, max_h=480, rayon=12):
    """Capture d'écran aux coins arrondis, avec ombre, réduite pour tenir dans la zone."""
    im = Image.open(chemin)
    ech = min(max_w / im.width, max_h / im.height, 1.0)
    return sprite_image(chemin, int(im.width * ech), rayon)


def git_texte(ref, chemin):
    return subprocess.run(["git", "-C", REPO, "show", f"{ref}:{chemin}"], capture_output=True, text=True,
                          check=True).stdout.split("\n")


def lignes_ajoutees(commit, chemin):
    diff = subprocess.run(["git", "-C", REPO, "show", "--format=", commit, "--", chemin], capture_output=True, text=True,
                          check=True).stdout.split("\n")
    ajout, n = set(), 0
    for l in diff:
        if l.startswith("@@"):
            n = int(l.split("+")[1].split(",")[0].split(" ")[0])
        elif l.startswith("+++") or l.startswith("---"):
            continue
        elif l.startswith("+"):
            ajout.add(n)
            n += 1
        elif l.startswith(" "):
            n += 1
    return ajout


def lignes_code(chemin, plages, forts=(), ref="5affd10", ajouts=()):
    texte = git_texte(ref, chemin)
    out = []
    for i, (a, b) in enumerate(plages):
        if i:
            out.append((None, "", "sep"))
        for n in range(a, b + 1):
            genre = "ajout" if n in ajouts else ("fort" if n in forts else "")
            out.append((n, texte[n - 1].replace("\t", "    "), genre))
    return out


def segments(t, langage):
    """Découpe une ligne en (texte, couleur), avec les mots-clés en rouge, les chaînes en saumon et les commentaires atténués."""
    marque = {"ts": "//", "sql": "--", "yml": "#"}[langage]
    chaine, coupe = None, len(t)
    for i, c in enumerate(t):
        if chaine:
            if c == chaine:
                chaine = None
            continue
        if t.startswith(marque, i) and (langage != "yml" or t[:i].strip() == ""):
            coupe = i
            break
        if c in "'\"`" and not (langage == "yml"):
            chaine = c
    code, comm = t[:coupe], t[coupe:]
    out, mot, chaine, cour = [], "", None, ""

    def vider_mot():
        nonlocal mot
        if mot:
            couleur = ROUGE if mot.lower() in MOTS_CLES[langage] else ENCRE
            out.append((mot, couleur))
            mot = ""

    i = 0
    while i < len(code):
        c = code[i]
        if langage != "yml" and c in "'\"`":
            vider_mot()
            j = code.find(c, i + 1)
            j = len(code) - 1 if j < 0 else j
            out.append((code[i : j + 1], COUL_CHAINE))
            i = j + 1
            continue
        if c.isalnum() or c == "_":
            mot += c
        else:
            vider_mot()
            out.append((c, ENCRE))
        i += 1
    vider_mot()
    if langage == "yml" and ":" in code and code.strip():
        # les clés YAML en rouge
        k = code.index(":")
        out = [(code[:k], ROUGE), (code[k:], ENCRE)]
    if comm:
        out.append((comm, ATTENUE))
    return out


def sprite_code(chemin, meta, lignes, langage, taille=17, max_w=1090, max_h=480):
    """Carte de code avec le fichier en en-tête, les numéros de ligne, les lignes clés en rouge et les ajouts en vert."""
    while True:
        fm = ImageFont.truetype(MONO, taille)
        lh = int(taille * 1.55)
        num_w = int(fm.getlength("0000")) + 16
        code_w = int(max(fm.getlength(t) for _, t, _ in lignes))
        largeur = max(720, 26 + num_w + 22 + code_w + 30)
        hauteur = 50 + 14 + lh * len(lignes) + 16
        if (largeur <= max_w and hauteur <= max_h) or taille <= 13:
            break
        taille -= 1
    largeur = min(largeur, max_w)
    im = Image.new("RGBA", (largeur, hauteur), (0, 0, 0, 0))
    fond_c = Image.new("RGBA", (largeur, hauteur), (16, 16, 16, 245))
    lueur = Image.new("L", (largeur, hauteur), 0)
    ImageDraw.Draw(lueur).ellipse([-largeur * 0.2, -hauteur * 0.5, largeur * 1.2, hauteur * 0.25], fill=45)
    lueur = lueur.filter(ImageFilter.GaussianBlur(30))
    rouge = Image.new("RGBA", (largeur, hauteur), (227, 36, 26, 0))
    rouge.putalpha(lueur)
    fond_c = Image.alpha_composite(fond_c, rouge)
    masque = Image.new("L", (largeur, hauteur), 0)
    ImageDraw.Draw(masque).rounded_rectangle([0, 0, largeur - 1, hauteur - 1], 14, fill=255)
    fond_c.putalpha(Image.fromarray(np.minimum(np.array(fond_c.split()[3]), np.array(masque))))
    im = Image.alpha_composite(im, fond_c)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, largeur - 1, hauteur - 1], 14, outline=(255, 255, 255, 44), width=1)
    # en-tête
    fh = ImageFont.truetype(MONO, 16)
    fs = police("sans", 17)
    d.text((24, 16), chemin, font=fh, fill=ENCRE + (255,))
    if meta:
        d.text((largeur - 24 - fs.getlength(meta), 15), meta, font=fs, fill=ATTENUE + (255,))
    d.line([(0, 50), (largeur, 50)], fill=(255, 255, 255, 30), width=1)
    y = 50 + 14
    for num, texte, genre in lignes:
        if genre == "sep":
            for k in range(3):
                d.ellipse([26 + num_w + 22 + k * 10, y + lh // 2 - 2, 30 + num_w + 22 + k * 10, y + lh // 2 + 2],
                          fill=ATTENUE + (255,))
            y += lh
            continue
        if genre == "fort":
            d.rectangle([1, y, largeur - 2, y + lh - 1], fill=(227, 36, 26, 46))
            d.rectangle([1, y, 4, y + lh - 1], fill=ROUGE + (255,))
        elif genre == "ajout":
            d.rectangle([1, y, largeur - 2, y + lh - 1], fill=(46, 160, 67, 52))
            d.text((10, y + (lh - taille) // 2 - 2), "+", font=fm, fill=(90, 200, 110, 255))
        if num is not None:
            n = str(num)
            d.text((26 + num_w - 16 - fm.getlength(n), y + (lh - taille) // 2 - 2), n, font=fm, fill=(110, 108, 104, 255))
        x = 26 + num_w + 22
        for morceau, couleur in segments(texte, langage):
            d.text((x, y + (lh - taille) // 2 - 2), morceau, font=fm, fill=couleur + (255,))
            x += fm.getlength(morceau)
        y += lh
    # ombre portée
    marge = 24
    out = Image.new("RGBA", (largeur + 2 * marge, hauteur + 2 * marge), (0, 0, 0, 0))
    ombre = Image.new("L", out.size, 0)
    ImageDraw.Draw(ombre).rounded_rectangle([marge, marge + 10, marge + largeur, marge + hauteur + 10], 14, fill=170)
    ombre = ombre.filter(ImageFilter.GaussianBlur(14))
    noir = Image.new("RGBA", out.size, (0, 0, 0, 0))
    noir.putalpha(ombre)
    out = Image.alpha_composite(out, noir)
    out.alpha_composite(im, (marge, marge))
    return np.array(out)


def sprite_commit(court, message, auteur, date, fichiers):
    """Carte d'un commit tiré de l'historique git du dépôt."""
    fm = ImageFont.truetype(MONO, 21)
    fg = ImageFont.truetype(MONO, 30)
    fs = police("sans", 19)
    largeur = int(max(760, fm.getlength(message) + 70))
    hauteur = 190
    im = Image.new("RGBA", (largeur, hauteur), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([0, 0, largeur - 1, hauteur - 1], 14, fill=(16, 16, 16, 245), outline=(255, 255, 255, 44), width=1)
    d.text((30, 24), "Commit", font=police("sans", 30), fill=ENCRE + (255,))
    d.text((30 + police("sans", 30).getlength("Commit "), 26), court, font=fg, fill=ROUGE + (255,))
    d.line([(0, 82), (largeur, 82)], fill=(255, 255, 255, 30), width=1)
    d.text((30, 98), message, font=fm, fill=ENCRE + (255,))
    d.text((30, 144), f"{auteur}, {date}", font=fs, fill=ATTENUE + (255,))
    d.text((largeur - 30 - fs.getlength(fichiers), 144), fichiers, font=fs, fill=ATTENUE + (255,))
    marge = 24
    out = Image.new("RGBA", (largeur + 2 * marge, hauteur + 2 * marge), (0, 0, 0, 0))
    ombre = Image.new("L", out.size, 0)
    ImageDraw.Draw(ombre).rounded_rectangle([marge, marge + 10, marge + largeur, marge + hauteur + 10], 14, fill=170)
    ombre = ombre.filter(ImageFilter.GaussianBlur(14))
    noir = Image.new("RGBA", out.size, (0, 0, 0, 0))
    noir.putalpha(ombre)
    out = Image.alpha_composite(out, noir)
    out.alpha_composite(im, (marge, marge))
    return np.array(out)


def preuve(sprite, etiquette):
    """Une preuve à l'écran, avec une petite étiquette puis la capture ou le code."""
    return empiler([(sprite_ligne_puce(etiquette, 21, ATTENUE), 0), (sprite, 0.12)], ecart=6)


def deux_colonnes(gauche, droite):
    """Place les éléments d'image à gauche et le texte à droite."""
    return gauche + droite


# ---------------------------------------------------------------------------
# Fond, bandeau de l'intervenant et barre de progression
# ---------------------------------------------------------------------------

def fond():
    img = np.zeros((H, W, 3), np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    # halo rouge en haut, comme le site
    d = ((xx - W / 2) / (W * 0.55)) ** 2 + ((yy + 120) / (H * 0.62)) ** 2
    halo = np.clip(1 - d, 0, 1) ** 1.6
    img += halo[..., None] * np.array([110, 9, 6], np.float32)
    # trame de points
    points = np.zeros((H, W), np.float32)
    points[11::22, 11::22] = 1
    points = cv2.GaussianBlur(points, (3, 3), 0.6) * 60
    img += points[..., None]
    return np.clip(img, 0, 255).astype(np.uint8)


def bandeau(nom, partie):
    n = sprite_texte(nom, "sans_m", 22, ENCRE, maxw=600, centre=False)
    p = sprite_texte(partie, "sans", 18, ATTENUE, maxw=600, centre=False)
    larg = max(n.shape[1], p.shape[1]) + 30
    h = n.shape[0] + p.shape[0] - 4
    out = np.zeros((h, larg, 4), np.uint8)
    out[: n.shape[0], 30 : 30 + n.shape[1]] = n
    out[n.shape[0] - 4 : n.shape[0] - 4 + p.shape[0], 30 : 30 + p.shape[1]] = np.maximum(
        out[n.shape[0] - 4 : n.shape[0] - 4 + p.shape[0], 30 : 30 + p.shape[1]], p)
    barre = Image.new("RGBA", (30, h), (0, 0, 0, 0))
    ImageDraw.Draw(barre).rounded_rectangle([10, 8, 13, h - 8], 2, fill=ROUGE + (255,))
    out[:, :30] = np.maximum(out[:, :30], np.array(barre))
    return out


# ---------------------------------------------------------------------------
# Animation et composition
# ---------------------------------------------------------------------------

def ease(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


def coller(frame, s, x, y, a):
    if a <= 0.003:
        return
    h, w = s.shape[:2]
    x0, y0 = max(x, 0), max(y, 0)
    x1, y1 = min(x + w, W), min(y + h, H)
    if x1 <= x0 or y1 <= y0:
        return
    sp = s[y0 - y : y1 - y, x0 - x : x1 - x]
    alpha = sp[..., 3:4].astype(np.float32) * (a / 255.0)
    zone = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = (zone * (1 - alpha) + sp[..., :3].astype(np.float32) * alpha).astype(np.uint8)


ENTREE, SORTIE, GLISSE = 0.5, 0.35, 22


class Scene:
    def __init__(self, nom, duree, temps, bandeau_txt=None, audio=None, debut_audio=0.0, fin_audio=None):
        self.nom, self.duree = nom, duree
        self.audio, self.debut_audio, self.fin_audio = audio, debut_audio, fin_audio
        self.bandeau = bandeau(*bandeau_txt) if bandeau_txt else None
        # Chaque temps est un couple (t, éléments)
        self.temps = sorted(temps, key=lambda b: b[0])

    def etat(self, t):
        """Éléments visibles à l'instant t, avec leur opacité et leur décalage."""
        vus, anime = [], False
        for i, (t0, elements) in enumerate(self.temps):
            t1 = self.temps[i + 1][0] if i + 1 < len(self.temps) else self.duree + 1
            if t < t0 or t > t1:
                continue
            sortie = 1.0
            if t > t1 - SORTIE:
                sortie = max(0.0, (t1 - t) / SORTIE)
                anime = True
            for s, x, y, d in elements:
                p = (t - t0 - d) / ENTREE
                if p <= 0:
                    continue
                if p < 1:
                    anime = True
                e = ease(p)
                vus.append((s, x, y + int(GLISSE * (1 - e)), e * sortie))
        return vus, anime


def rendre_scene(sc, fond_img, t_global0, total, sortie, seulement=None):
    """Avec une liste d'instants, rend des images fixes, sinon la vidéo complète de la scène."""
    n = int(round(sc.duree * FPS))
    if seulement is None:
        tmp = sortie.replace(".mp4", ".tmp.mp4")
        proc = subprocess.Popen(
            ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
             "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", tmp],
            stdin=subprocess.PIPE)
        instants = [i / FPS for i in range(n)]
    else:
        instants = seulement
    precedent, cle_prec = None, None
    images = []
    for t in instants:
        vus, anime = sc.etat(t)
        a_bandeau = ease(t / 0.8) if sc.bandeau is not None else 0
        a_fondu = min(1.0, t / 0.25, (sc.duree - t) / 0.25) if sc.audio is None else 1.0
        prog = int((t_global0 + t) / total * W)
        cle = (tuple((id(s), x, y, round(a, 3)) for s, x, y, a in vus), round(a_bandeau, 3), prog, round(a_fondu, 3))
        if cle == cle_prec and precedent is not None:
            frame = precedent
        else:
            frame = fond_img.copy()
            for s, x, y, a in vus:
                coller(frame, s, x, y, a * a_fondu)
            if sc.bandeau is not None:
                coller(frame, sc.bandeau, 44, 628, a_bandeau)
            # barre de progression fine en bas
            frame[H - 4 : H, :] = (34, 34, 34)
            frame[H - 4 : H, :prog] = (227, 36, 26)
            precedent, cle_prec = frame, cle
        if seulement is None:
            proc.stdin.write(frame.tobytes())
        else:
            images.append(frame.copy())
    if seulement is None:
        proc.stdin.close()
        if proc.wait() == 0:
            os.replace(tmp, sortie)
        else:
            raise SystemExit(f"ffmpeg a échoué pour {sortie}")
    return images


# ---------------------------------------------------------------------------
# Le storyboard
# ---------------------------------------------------------------------------

A = {
    "j_intro": f"{AUDIOS}/jeremy_introduction.mp4",
    "j_justif": f"{AUDIOS}/jeremy_justification.mp4",
    "o_justif": f"{AUDIOS}/olwen_justification.mp4",
    "a_justif": f"{AUDIOS}/adam_justification.mp3",
    "j_spec": f"{AUDIOS}/jeremy_specificite.mp4",
    "o_spec": f"{AUDIOS}/olwen_specificite.mp4",
    "a_spec": f"{AUDIOS}/adam_specificite.mp3",
}


def duree_audio(chemin):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", chemin],
                       capture_output=True, text=True)
    return float(r.stdout)


ACCUEIL = f"{ICI}/captures/accueil.png"
BILLET = f"{ICI}/captures/billet.png"


def storyboard():
    sc = []
    rouge, encre, att = ROUGE, ENCRE, ATTENUE
    edge = "supabase/functions/passkeys/index.ts"
    schema = "supabase/migrations/20261129000000_schema.sql"
    P = {
        "demo": capture(f"{PREUVES}/demo_copie.png"),
        "qrng": sprite_code("lib/qrng.ts", "commit 0860383, 9 décembre, Jérémy Girard",
                            lignes_code("lib/qrng.ts", [(59, 67), (72, 76)], {59, 63, 64, 65, 66, 75}), "ts"),
        "rls": sprite_code(schema, "commit 58f660f, 4 décembre", lignes_code(schema, [(59, 73)], {63, 64, 65, 69, 73}), "sql"),
        "table": sprite_code(schema, "commit 58f660f, 4 décembre", lignes_code(schema, [(30, 43)], {31, 38}), "sql"),
        "edge": sprite_code(edge, "version actuelle sur main", lignes_code(edge, [(479, 479), (484, 496)], {487, 489, 492}), "ts"),
        "commit_next": sprite_commit("ea21d87", "feat: initialize Next.js project with TypeScript and ESLint",
                                     "Adam Benahmed", "23 novembre 2026", "23 fichiers"),
        "accueil": capture(f"{PREUVES}/accueil_protections.png"),
        "virement": capture(f"{ICI}/site/apercu_0.png", max_w=900),
        "virements_sql": sprite_code("supabase/migrations/20261206000000_virements.sql", "commit dd310f2, 6 décembre, Adam Benahmed",
                                     lignes_code("supabase/migrations/20261206000000_virements.sql", [(62, 67), (77, 79)], {66, 78}), "sql"),
        "excel": capture(f"{PREUVES}/excel.png"),
        "pr32": capture(f"{PREUVES}/pr32.png"),
        "commit_132": capture(f"{PREUVES}/commit_132d4d6.png"),
        "diff_132": sprite_code(edge, "commit 132d4d6, 5 décembre",
                                lignes_code(edge, [(311, 324)], ref="132d4d6", ajouts=lignes_ajoutees("132d4d6", edge)), "ts"),
        "pr27": capture(f"{PREUVES}/pr27.png"),
        "ci": sprite_code(".github/workflows/ci.yml", "commit d365f96, 23 novembre, Adam Benahmed",
                          lignes_code(".github/workflows/ci.yml", [(3, 6), (21, 25), (30, 34)], {22, 25, 31, 34}), "yml"),
    }

    sc.append(Scene("00_titre", 4.0, [
        (0.0, empiler([
            (sprite_texte("Noclone", "serif_it", 120, ROSE, ((255, 214, 214), 0.9, 16), maxw=1100), 0),
            (sprite_texte("Copiez-nous. Vous n’y arriverez pas.", "serif", 40, ENCRE, lueur_blanche(0.7), maxw=1100), 0.5),
            (sprite_texte("Projet libre 8WEB101, UQAC, automne 2026, groupe 11", "sans", 22, ATTENUE, maxw=1100), 1.0),
        ], ecart=6)),
    ]))

    d = duree_audio(A["j_intro"]) + 0.5
    sc.append(Scene("01_presentation", d, [
        (0.0, titre("Noclone", "Adam, Olwen, Gabriel et Jeremy", taille=96, italique=True)),
        (6.9, liste("La fraude prend mille formes", [
            "Un faux conseiller qui vous presse de virer votre argent",
            "Un ami piraté qui vous réclame de l’aide",
            "Un faux billet"], [0.4, 3.2, 6.0])),
        (15.2, titre("Une protection pour chaque arnaque", "Une banque en ligne fictive, conçue contre la fraude")),
        (21.0, liste("Six protections", [
            "Connexion par empreinte, sans mot de passe",
            "Virements à délai, annulables",
            "Le Check entre amis, en personne",
            "« Un appel ? » vérifie votre banque",
            "Un code de détresse ouvre un faux compte",
            "Un billet quantique impossible à copier"], [0.3, 2.5, 6.0, 8.5, 12.0, 15.8])),
        (38.6, image(ACCUEIL, "Le site est en ligne : noclone-fawn.vercel.app", largeur=760)),
        (43.4, titre("Place aux technologies")),
    ], ("Jeremy Girard", "Présentation"), A["j_intro"]))

    sc.append(Scene("02_carton_justification", 3.0, [
        (0.0, titre("Justification", "Nos choix technologiques", taille=84)),
    ]))

    d = duree_audio(A["j_justif"]) + 0.5
    sc.append(Scene("03_jeremy_justification", d, [
        (0.4, image(BILLET, "Le démonstrateur du billet quantique", largeur=720)),
        (8.8, titre("Stephen Wiesner", "Le physicien à l’origine de l’idée")),
        (11.6, liste("Un billet fait de lumière", [
            "16 photons",
            "Chacun passé dans un filtre droit ou penché",
            "Chacun porte une valeur, 0 ou 1"], [0.2, 2.6, 4.6])),
        (19.3, titre("Mesurer un photon, c’est le modifier", "La banque garde ses choix secrets")),
        (28.9, chiffre("1 sur 100", "La chance qu’un faux billet passe", "Théorème de non-clonage, avec 16 photons")),
        (35.8, preuve(P["demo"], "Le démonstrateur en ligne, quand le faussaire copie le billet")),
        (41.3, rangee("Nous simulons le vrai protocole", [
            sprite_boite("Émettre", "la banque crée le billet"),
            sprite_boite("Copier", "le faussaire mesure"),
            sprite_boite("Vérifier", "photon par photon", accent=True)], [0.3, 2.5, 4.9], trait=True)),
        (48.9, titre("Il faut du vrai hasard", "Sinon le faussaire peut deviner les choix de la banque")),
        (56.8, liste_coloree("D’où vient le hasard ?", [
            ("Math.random : calculé par une formule", ATTENUE, ATTENUE),
            ("API de l’ANU : les fluctuations quantiques du vide", ROUGE, ENCRE)], [0.3, 4.5])),
        (70.0, titre("La clé reste côté serveur", "Une route Next.js appelle l’API, le navigateur ne voit jamais la clé")),
        (73.9, preuve(P["qrng"], "Dans le code : la clé, la réserve et le générateur de secours")),
        (84.0, titre("Un générateur de secours", "Cryptographique, pour que la démonstration marche toujours")),
    ], ("Jeremy Girard", "Justification"), A["j_justif"]))

    d = duree_audio(A["o_justif"]) + 0.5
    sc.append(Scene("04_olwen_justification", d, [
        (0.1, liste("La sécurité des comptes", [
            "Connexion par passkey",
            "Confirmation des opérations sensibles",
            "Le Check",
            "Récupération du compte",
            "Règles de sécurité de la base"], [3.9, 5.7, 7.6, 8.6, 10.2])),
        (13.1, titre("Supabase", "Une vraie base PostgreSQL", taille=86)),
        (18.1, titre("Des données liées entre elles", "Clients, comptes, virements, amis")),
        (23.1, rangee("Relationnel plutôt que NoSQL", [
            sprite_boite("PostgreSQL", "Supabase, notre choix", largeur=260, accent=True),
            sprite_boite("Firebase", "base NoSQL", largeur=260)], [0.3, 0.9])),
        (29.1, chiffre("RLS", "Chaque client ne voit que ses données", "Même si quelqu’un contourne le site")),
        (34.0, preuve(P["rls"], "Les règles RLS, écrites directement dans la base")),
        (39.1, titre("Sans serveur à coder ni à héberger", "Supabase s’en charge")),
        (45.1, liste("Les passkeys (WebAuthn)", [
            "La clé privée ne quitte jamais le téléphone",
            "Noclone ne garde que la clé publique"], [4.0, 7.0])),
        (54.0, preuve(P["table"], "La table des passkeys : seule la clé publique est gardée")),
        (58.0, liste_coloree("Et les autres solutions ?", [
            ("Mot de passe : il se vole", ATTENUE, ATTENUE),
            ("Code par SMS : il se détourne", ATTENUE, ATTENUE),
            ("Application de codes : elle s’hameçonne", ATTENUE, ATTENUE),
            ("Passkey : liée au vrai site, inutile sur un faux", ROUGE, ENCRE)], [2.1, 6.1, 7.6, 13.1])),
        (77.1, preuve(P["edge"], "La fonction Edge vérifie la signature sur le serveur")),
        (81.5, liste("La fonction Edge", [
            "Vérifie chaque signature sur le serveur",
            "Le navigateur, lui, peut être modifié",
            "Seule à détenir la clé secrète de la base"], [0.2, 1.0, 6.6])),
    ], ("Olwen Cravilly-Mitaine", "Justification"), A["o_justif"]))

    fin_adam = 103.2
    sc.append(Scene("05_adam_justification", fin_adam + 0.5, [
        (0.6, titre("Référent technique", "La base du projet")),
        (8.4, preuve(P["commit_next"], "Dans l’historique git du dépôt")),
        (13.6, liste("La base du projet", [
            "Next.js",
            "TypeScript",
            "ESLint et Prettier",
            "Les variables CSS du site"], [0.2, 0.6, 1.5, 3.4])),
        (19.9, liste("Next.js plutôt que HTML et JavaScript", [
            "Un cadre commun pour toute l’équipe",
            "Le routage intégré",
            "Des composants sans code dupliqué"], [6.6, 14.4, 16.0])),
        (39.3, titre("TypeScript", "Les erreurs repérées avant la mise en ligne", taille=86)),
        (49.1, liste("Les composants communs", [
            "Boutons et champs",
            "Fenêtres",
            "Minuteur des virements",
            "Page d’accueil"], [2.0, 5.5, 8.0, 10.3])),
        (60.2, preuve(P["accueil"], "La page d’accueil en ligne : une protection pour chaque arnaque")),
        (65.6, titre("Virements à délai", "De 1 à 30 jours, annulables, seulement vers un ami checké")),
        (72.6, preuve(P["virement"], "Sur le site : le virement attend, on peut encore l’annuler")),
        (80.4, preuve(P["virements_sql"], "Dans la base : un virement seulement vers un ami checké")),
        (84.6, rangee("Cartes et ange gardien", [
            sprite_boite("Cartes", "bloquées en un clic, débloquées par passkey", largeur=330),
            sprite_boite("Ange gardien", "un ami checké approuve les gros virements", largeur=330, accent=True)], [3.5, 7.7])),
    ], ("Adam Benahmed", "Justification"), A["a_justif"], fin_audio=fin_adam))

    sc.append(Scene("06_carton_specificite", 3.0, [
        (0.0, titre("Spécificité", "Les moments clés du projet", taille=84)),
    ]))

    d = duree_audio(A["j_spec"]) + 0.5
    sc.append(Scene("07_jeremy_specificite", d, [
        (0.0, titre("Le test d’utilisabilité", "Mené en simulation")),
        (5.0, liste("3 testeurs, 3 tâches", [
            "Repérer un faux appel et annuler le virement",
            "Faire un Check avec une amie",
            "Essayer de copier le billet quantique"], [3.0, 5.8, 7.6])),
        (15.2, liste("Ce que nous avons mesuré", [
            "La réussite et le temps",
            "La facilité, de 1 à 7",
            "Le questionnaire SUS"], [0.2, 2.4, 5.0])),
        (22.4, preuve(P["excel"], "Notre feuille de collecte, remplie pendant la simulation")),
        (26.0, rangee("Résultats", [
            sprite_boite("3 sur 3", "faux appel", largeur=220),
            sprite_boite("3 sur 3", "Check", largeur=220),
            sprite_boite("2 sur 3", "billet, sans aide", largeur=220)], [0.0, 0.8, 1.6], sous="Réussites sans aide")),
        (30.6, chiffre("73", "Score SUS moyen, sur 100", "Dans la moyenne")),
        (36.5, liste("Deux choses à corriger", [
            "Billet : la consigne est trop loin des boutons",
            "« Un appel ? » deviendra « Vérifier un appel »"], [2.5, 12.5])),
    ], ("Jeremy Girard", "Spécificité"), A["j_spec"]))

    d = duree_audio(A["o_spec"]) + 0.5
    sc.append(Scene("08_olwen_specificite", d, [
        (0.4, titre("Deux moments clés", "Olwen Cravilly-Mitaine")),
        (3.2, preuve(P["pr32"], "Sur GitHub, la pull request #32")),
        (9.2, rangee("Pull request #32, 4 décembre", [
            sprite_boite("Le téléphone", "crée la passkey et signe le défi", largeur=320),
            sprite_boite("La fonction Edge", "vérifie la signature", largeur=320, accent=True)], [3.4, 4.6], trait=True,
            sous="La première inscription et connexion par passkey de bout en bout")),
        (17.9, preuve(P["commit_132"], "Sur GitHub, le commit 132d4d6")),
        (22.4, liste_coloree("Commit 132d4d6, 5 décembre", [
            ("Avant : la passkey confirmait qu’une opération avait lieu", ATTENUE, ATTENUE),
            ("Après : le défi contient l’empreinte de l’opération et de ses détails", ROUGE, ENCRE)], [1.1, 4.1])),
        (29.6, preuve(P["diff_132"], "Le changement du commit : l’empreinte de l’opération entre dans le défi")),
        (36.9, titre("Ce qu’on signe est exactement ce qu’on fait", "Personne ne peut changer le montant après la signature")),
    ], ("Olwen Cravilly-Mitaine", "Spécificité"), A["o_spec"]))

    d = duree_audio(A["a_spec"]) + 0.5
    sc.append(Scene("09_adam_specificite", d, [
        (0.6, titre("L’intégration continue", "GitHub Actions")),
        (4.6, preuve(P["pr27"], "Sur GitHub, la pull request #27")),
        (9.0, preuve(P["ci"], "Le pipeline : les quatre vérifications")),
        (15.6, rangee("À chaque pull request", [
            sprite_boite("Prettier", "le formatage", largeur=225),
            sprite_boite("ESLint", "les erreurs", largeur=225),
            sprite_boite("TypeScript", "les types", largeur=225),
            sprite_boite("Build", "le site compile", largeur=225, accent=True)], [1.0, 3.6, 5.6, 7.8], trait=True)),
        (29.6, liste("Relié à Vercel", [
            "Une adresse de test par pull request",
            "Fusion sur main : mise en ligne automatique"], [2.8, 6.5])),
        (44.8, titre("La qualité vérifiée automatiquement", "À chaque changement, avant la mise en ligne")),
    ], ("Adam Benahmed", "Spécificité"), A["a_spec"]))

    sc.append(Scene("10_fin", 6.0, [
        (0.0, empiler([
            (sprite_texte("Merci", "serif_it", 110, ROSE, ((255, 214, 214), 0.9, 16), maxw=1100), 0),
            (sprite_texte("noclone-fawn.vercel.app", "sans_m", 28, ENCRE, maxw=1100), 0.5),
            (sprite_texte("github.com/Cravilly-Olwen/noclone", "sans", 24, ATTENUE, maxw=1100), 0.8),
            (sprite_texte("Jeremy Girard, Olwen Cravilly-Mitaine, Adam Benahmed et Gabriel Lessard", "sans", 20, ATTENUE, maxw=1100), 1.2),
        ], ecart=8)),
    ]))
    return sc


# ---------------------------------------------------------------------------
# Chaque scène reçoit son audio, égalisé, à la durée exacte de la scène
# ---------------------------------------------------------------------------

def son_scene(sc, sortie):
    if sc.audio is None:
        cmd = ["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", f"{sc.duree:.3f}",
               "-c:a", "pcm_s16le", sortie]
    else:
        pre = ""
        if sc.fin_audio:
            pre = f"atrim=0:{sc.fin_audio},asetpts=N/SR/TB,afade=t=out:st={sc.fin_audio - 0.25:.2f}:d=0.25,"
        filtre = pre + "aresample=48000,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,"
        filtre += f"apad,atrim=0:{sc.duree:.3f},aformat=channel_layouts=stereo"
        cmd = ["ffmpeg", "-y", "-v", "error", "-i", sc.audio, "-vn", "-af", filtre, "-c:a", "pcm_s16le", sortie]
    subprocess.run(cmd, check=True)


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "images"
    scenes = storyboard()
    total = sum(s.duree for s in scenes)
    print(f"{len(scenes)} scènes, durée totale {total:.1f} s ({int(total // 60)} min {total % 60:.0f} s)")
    fond_img = fond()
    os.makedirs(f"{ICI}/scenes", exist_ok=True)
    if mode == "images":
        verifs = {"03_jeremy_justification": [38.5, 46.5, 79.0], "04_olwen_justification": [36.5, 56.0, 79.3, 89.0],
                  "05_adam_justification": [11.0, 18.0, 63.0, 76.5, 82.5], "07_jeremy_specificite": [24.2],
                  "08_olwen_specificite": [6.2, 15.0, 20.2, 27.5, 33.0], "09_adam_specificite": [6.8, 12.3, 25.0]}
        t0 = 0.0
        for s in scenes:
            if s.nom in verifs:
                for t, im in zip(verifs[s.nom], rendre_scene(s, fond_img, t0, total, None, verifs[s.nom])):
                    Image.fromarray(im).save(f"{ICI}/verif_{s.nom}_{t:05.1f}.jpg", quality=88)
            t0 += s.duree
        return
    t0 = 0.0
    listes_v, listes_a = [], []
    for s in scenes:
        v, a = f"{ICI}/scenes/{s.nom}.mp4", f"{ICI}/scenes/{s.nom}.wav"
        if not os.path.exists(v):
            rendre_scene(s, fond_img, t0, total, v)
        son_scene(s, a)
        listes_v.append(v); listes_a.append(a)
        t0 += s.duree
        print("scène prête", s.nom, flush=True)
    with open(f"{ICI}/scenes/video.txt", "w") as f:
        f.writelines(f"file '{p}'\n" for p in listes_v)
    with open(f"{ICI}/scenes/audio.txt", "w") as f:
        f.writelines(f"file '{p}'\n" for p in listes_a)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", f"{ICI}/scenes/video.txt",
                    "-c", "copy", f"{ICI}/video_seule.mp4"], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", f"{ICI}/scenes/audio.txt",
                    "-c:a", "aac", "-b:a", "160k", f"{ICI}/son.m4a"], check=True)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{ICI}/video_seule.mp4", "-i", f"{ICI}/son.m4a",
                    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "copy", "-shortest",
                    f"{ICI}/noclone_video_base.mp4"], check=True)
    print("vidéo prête")


if __name__ == "__main__":
    main()
