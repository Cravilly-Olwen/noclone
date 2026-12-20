"""Outils de dessin de la pub Noclone, utilisés par pub3.py.

Vrai site filmé, appareils en perspective, textes qui se dévoilent, clones, compteurs et mosaïque.
Ce fichier contient aussi la première version de la pub, calée sur une musique à 120 BPM.
"""
import glob
import math
import os
import subprocess
import sys
from functools import lru_cache

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from video import police

W, H, FPS = 1280, 720, 30
DUREE = 84.3
ICI = os.path.dirname(os.path.abspath(__file__))
SITE = f"{ICI}/site"

ENCRE = (234, 231, 224)
ATT = (150, 147, 141)
ROUGE = (227, 36, 26)
ROUGE_CLAIR = (255, 91, 77)
ROSE = (255, 224, 224)


# ---------------------------------------------------------------------------
# Outils de dessin
# ---------------------------------------------------------------------------

def ease(x):
    x = min(max(x, 0.0), 1.0)
    return 1 - (1 - x) ** 3


def ease_io(x):
    x = min(max(x, 0.0), 1.0)
    return 3 * x * x - 2 * x * x * x


def prog(t, a, d):
    return min(max((t - a) / d, 0.0), 1.0)


def texte(txt, taille, nom="sans_m", couleur=ENCRE, lueur=None, suivi=-0.02, interligne=1.1):
    """Texte en RGBA, lettre par lettre pour régler l'approche. Plusieurs lignes séparées par \\n."""
    f = police(nom, taille)
    lignes = txt.split("\n")
    asc, desc = f.getmetrics()
    hl = int((asc + desc) * interligne)

    def largeur(l):
        return sum(f.getlength(c) for c in l) + suivi * taille * max(0, len(l) - 1)

    lw = int(max(largeur(l) for l in lignes)) + 2
    marge = 34 if lueur else 6
    w, h = lw + 2 * marge, hl * len(lignes) + 2 * marge
    masque = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(masque)
    for i, l in enumerate(lignes):
        x = marge + (lw - largeur(l)) / 2
        for c in l:
            d.text((x, marge + i * hl), c, font=f, fill=255)
            x += f.getlength(c) + suivi * taille
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if lueur:
        coul, force, rayon = lueur
        flou = masque.filter(ImageFilter.GaussianBlur(rayon)).point(lambda v: int(min(255, v * force)))
        calque = Image.new("RGBA", (w, h), coul + (0,))
        calque.putalpha(flou)
        out = Image.alpha_composite(out, calque)
    calque = Image.new("RGBA", (w, h), couleur + (0,))
    calque.putalpha(masque)
    return np.array(Image.alpha_composite(out, calque))


LUEUR = ((255, 255, 255), 0.85, 10)
LUEUR_ROSE = ((255, 214, 214), 1.0, 18)
LUEUR_ROUGE = ((255, 80, 60), 1.2, 16)


def coller(frame, s, cx, cy, a=1.0, ech=1.0, clip=None):
    """Colle un sprite RGBA centré en (cx, cy). Avec clip = (y_haut, y_bas), rien n'est dessiné hors de cette bande."""
    if a <= 0.003 or s is None:
        return
    if abs(ech - 1.0) > 0.003:
        s = cv2.resize(s, (max(1, int(s.shape[1] * ech)), max(1, int(s.shape[0] * ech))), interpolation=cv2.INTER_AREA if ech < 1 else cv2.INTER_LINEAR)
    h, w = s.shape[:2]
    x, y = int(round(cx - w / 2)), int(round(cy - h / 2))
    x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + w, W), min(y + h, H)
    if clip:
        y0, y1 = max(y0, clip[0]), min(y1, clip[1])
    if x1 <= x0 or y1 <= y0:
        return
    sp = s[y0 - y : y1 - y, x0 - x : x1 - x]
    if sp.shape[2] == 3:
        alpha = np.full(sp.shape[:2] + (1,), a, np.float32)
    else:
        alpha = sp[..., 3:4].astype(np.float32) * (a / 255.0)
    zone = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = (zone * (1 - alpha) + sp[..., :3].astype(np.float32) * alpha).astype(np.uint8)


def coller_gauche(frame, s, x, cy, a=1.0, clip=None):
    coller(frame, s, x + s.shape[1] / 2, cy, a, 1.0, clip)


def teinter(s, couleur):
    out = s.copy()
    out[..., :3] = np.array(couleur, np.uint8)
    return out


def balayage(s, p, largeur=0.18, force=140):
    """Reflet lumineux qui traverse le sprite en diagonale, p de 0 à 1."""
    h, w = s.shape[:2]
    xs = np.arange(w)[None, :] + np.arange(h)[:, None] * 0.35
    centre = -largeur * w + p * (w * (1 + 2 * largeur) + h * 0.35)
    poids = np.exp(-((xs - centre) / (largeur * w * 0.5)) ** 2)
    out = s.copy()
    a = s[..., 3:4].astype(np.float32) / 255
    out[..., :3] = np.clip(s[..., :3].astype(np.float32) + force * poids[..., None] * a, 0, 255).astype(np.uint8)
    return out


def apparition_montante(frame, s, cx, cy, t, t0, duree=0.55, a=1.0, ech=1.0):
    """Le texte monte depuis une ligne invisible, comme dans les publicités Apple."""
    p = ease(prog(t, t0, duree))
    if p <= 0:
        return
    h = s.shape[0] * ech
    bas = int(cy + h / 2) + 2
    coller(frame, s, cx, cy + (1 - p) * h * 0.9, a, ech, clip=(0, bas))


def carte_arrondie(img, rayon=22, bord=True):
    """Image RGB -> RGBA aux coins arrondis, avec un fin contour."""
    h, w = img.shape[:2]
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], rayon, fill=255)
    out = np.dstack([img[..., :3], np.array(m)])
    if bord:
        pil = Image.fromarray(out)
        ImageDraw.Draw(pil).rounded_rectangle([0, 0, w - 1, h - 1], rayon, outline=(255, 255, 255, 50), width=2)
        out = np.array(pil)
    return out


# ---------------------------------------------------------------------------
# Rushes filmés et images fixes
# ---------------------------------------------------------------------------

class Rush:
    def __init__(self, nom):
        self.f = sorted(glob.glob(f"{SITE}/{nom}/*.jpg"))

    def __len__(self):
        return len(self.f)

    @lru_cache(maxsize=48)
    def img(self, i):
        i = int(min(max(i, 0), len(self.f) - 1))
        return cv2.imread(self.f[i])[:, :, ::-1].copy()


R = {n: Rush(n) for n in ["accueil_defile", "billet_heros", "billet_parcours", "billet_demo", "billet_verdict",
                          "billet_chiffres", "billet_mobile"]}


def png(chemin):
    return np.array(Image.open(chemin).convert("RGBA"))


BILLET = png(f"{ICI}/billet_seul.png")
APERCU_DELAI = png(f"{SITE}/apercu_0.png")
APERCU_COFFRE = png(f"{SITE}/apercu_2.png")
APERCU_DETRESSE = png(f"{SITE}/apercu_4.png")
APERCU_CHECK = png(f"{SITE}/apercu_7.png")
CONNEXION = cv2.imread(f"{SITE}/connexion.jpg")[:, :, ::-1].copy()


def redim(s, largeur):
    h = int(s.shape[0] * largeur / s.shape[1])
    return cv2.resize(s, (largeur, h), interpolation=cv2.INTER_AREA)


# ---------------------------------------------------------------------------
# Appareils, avec l'ordinateur en perspective et le téléphone
# ---------------------------------------------------------------------------

def quad_perspective(cx, cy, w, h, rot):
    """Coins d'un rectangle tourné autour de l'axe vertical (rot de -1 à 1)."""
    k = 0.16 * rot
    dx = w / 2 * (1 - abs(rot) * 0.12)
    hg = h / 2 * (1 + k)
    hd = h / 2 * (1 - k)
    return np.float32([[cx - dx, cy - hg], [cx + dx, cy - hd], [cx + dx, cy + hd], [cx - dx, cy + hg]])


def plaquer(frame, img, quad, a=1.0):
    """Plaque une image RGB (ou RGBA) sur un quadrilatère de l'image finale."""
    h, w = img.shape[:2]
    x0, y0 = np.floor(quad.min(0)).astype(int)
    x1, y1 = np.ceil(quad.max(0)).astype(int)
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W), min(y1, H)
    if x1 <= x0 or y1 <= y0:
        return
    dst = quad - np.float32([x0, y0])
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), dst)
    taille = (x1 - x0, y1 - y0)
    rgb = cv2.warpPerspective(np.ascontiguousarray(img[..., :3]), M, taille, flags=cv2.INTER_LINEAR)
    if img.shape[2] == 4:
        al = cv2.warpPerspective(np.ascontiguousarray(img[..., 3]), M, taille, flags=cv2.INTER_LINEAR).astype(np.float32) / 255
    else:
        al = cv2.warpPerspective(np.full((h, w), 255, np.uint8), M, taille, flags=cv2.INTER_LINEAR).astype(np.float32) / 255
    al = al[..., None] * a
    zone = frame[y0:y1, x0:x1].astype(np.float32)
    frame[y0:y1, x0:x1] = (zone * (1 - al) + rgb.astype(np.float32) * al).astype(np.uint8)


def ombre(frame, cx, cy, w, h, force=0.6):
    o = np.zeros((int(h * 2), int(w * 1.4)), np.float32)
    cv2.ellipse(o, (o.shape[1] // 2, o.shape[0] // 2), (int(w * 0.55), int(h * 0.5)), 0, 0, 360, 1.0, -1)
    o = cv2.GaussianBlur(o, (0, 0), h * 0.35)
    y0, x0 = int(cy - o.shape[0] / 2), int(cx - o.shape[1] / 2)
    ys, xs = max(y0, 0), max(x0, 0)
    ye, xe = min(y0 + o.shape[0], H), min(x0 + o.shape[1], W)
    if ye <= ys or xe <= xs:
        return
    m = o[ys - y0 : ye - y0, xs - x0 : xe - x0][..., None] * force
    frame[ys:ye, xs:xe] = (frame[ys:ye, xs:xe].astype(np.float32) * (1 - m)).astype(np.uint8)


def ordinateur(frame, ecran, cx, cy, largeur, rot=0.0, a=1.0):
    h = largeur * 0.625
    ombre(frame, cx, cy + h * 0.62, largeur, 40, 0.7 * a)
    cadre = quad_perspective(cx, cy, largeur + 26, h + 26, rot)
    fond = np.zeros((10, 16, 3), np.uint8) + 14
    plaquer(frame, fond, cadre, a)
    plaquer(frame, ecran, quad_perspective(cx, cy, largeur, h, rot), a)
    # le socle, un trapèze fin sous l'écran
    bas = cadre[3][1], cadre[2][1]
    socle = np.float32([[cadre[3][0] - 40, max(bas) + 2], [cadre[2][0] + 40, max(bas) + 2],
                        [cadre[2][0] + 70, max(bas) + 16], [cadre[3][0] - 70, max(bas) + 16]])
    plaquer(frame, np.zeros((4, 4, 3), np.uint8) + 40, socle, a)


@lru_cache(maxsize=8)
def masque_tel(w, h):
    m = Image.new("L", (w, h), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, w - 1, h - 1], int(w * 0.13), fill=255)
    return np.array(m)


def telephone(frame, ecran, cx, cy, hauteur, a=1.0):
    w = int(hauteur * 0.462)
    hh = int(hauteur)
    ombre(frame, cx, cy + hh * 0.48, w, 30, 0.6 * a)
    corps = np.zeros((hh, w, 4), np.uint8)
    corps[..., :3] = 16
    corps[..., 3] = masque_tel(w, hh)
    coller(frame, corps, cx, cy, a)
    bw, bh = w - 14, hh - 14
    e = cv2.resize(ecran, (bw, bh), interpolation=cv2.INTER_AREA)
    e = np.dstack([e, masque_tel(bw, bh)])
    coller(frame, e, cx, cy, a)


def fenetre(frame, img, cx, cy, largeur, a=1.0, ech=1.0, rot=0.0):
    """Une capture flottante aux coins arrondis, avec ombre."""
    h = img.shape[0] * largeur / img.shape[1]
    ombre(frame, cx, cy + h * 0.55 * ech, largeur * ech, 40, 0.6 * a)
    s = carte_arrondie(cv2.resize(img[..., :3], (int(largeur), int(h)), interpolation=cv2.INTER_AREA), 18)
    if abs(rot) > 0.01:
        plaquer(frame, s, quad_perspective(cx, cy, largeur * ech, h * ech, rot), a)
    else:
        coller(frame, s, cx, cy, a, ech)


# ---------------------------------------------------------------------------
# Fond vivant avec des halos rouges qui dérivent, du grain et une vignette
# ---------------------------------------------------------------------------

def halo(rayon, couleur):
    yy, xx = np.mgrid[-rayon:rayon, -rayon:rayon].astype(np.float32)
    d = np.sqrt(xx ** 2 + yy ** 2) / rayon
    v = np.clip(1 - d, 0, 1) ** 2.2
    return (v[..., None] * np.array(couleur, np.float32)).astype(np.uint8)


HALO1 = halo(560, (150, 14, 8))
HALO2 = halo(420, (90, 8, 6))
rng = np.random.default_rng(5)
GRAIN = [rng.normal(0, 6, (H, W, 1)).astype(np.int16) for _ in range(6)]
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
VIGNETTE = (1 - 0.45 * np.clip((((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H / 2) / (H * 0.7)) ** 2) - 0.25, 0, 1))[..., None]


def ajouter_halo(frame, h, cx, cy, k):
    r = h.shape[0] // 2
    x0, y0 = int(cx - r), int(cy - r)
    xs, ys, xe, ye = max(x0, 0), max(y0, 0), min(x0 + 2 * r, W), min(y0 + 2 * r, H)
    if xe <= xs or ye <= ys:
        return
    part = h[ys - y0 : ye - y0, xs - x0 : xe - x0]
    frame[ys:ye, xs:xe] = cv2.add(frame[ys:ye, xs:xe], cv2.convertScaleAbs(part, alpha=k))


def fond(t, k=1.0):
    f = np.zeros((H, W, 3), np.uint8)
    ajouter_halo(f, HALO1, W / 2 + 220 * math.sin(t * 0.23), -90 + 50 * math.cos(t * 0.19), k)
    ajouter_halo(f, HALO2, W * 0.15 + 120 * math.sin(t * 0.17 + 2), H + 80 + 40 * math.sin(t * 0.3), 0.7 * k)
    return f


def finition(f, t):
    g = GRAIN[int(t * FPS) % len(GRAIN)]
    out = np.clip(f.astype(np.int16) + g, 0, 255).astype(np.float32) * VIGNETTE
    return out.astype(np.uint8)


# ---------------------------------------------------------------------------
# Rythme, avec les grosses caisses et les impacts de la musique
# ---------------------------------------------------------------------------

GROOVE = [(8, 26), (42, 58), (58, 70), (74, 80)]
SILENCES = [(7.75, 8.0), (41.75, 42.0), (73.75, 74.0)]
KICKS = [b * 0.5 for b in range(160) if any(a <= b * 0.5 < c for a, c in GROOVE)
         and not any(a <= b * 0.5 < c for a, c in SILENCES)]
KICKS = np.array(KICKS)
IMPACTS = {8: 1.0, 42: 1.0, 74: 0.9, 80: 0.8}


def bosse(t):
    prec = KICKS[KICKS <= t]
    if not len(prec):
        return 0.0
    return math.exp(-(t - prec[-1]) / 0.11)


# ---------------------------------------------------------------------------
# Sprites préparés
# ---------------------------------------------------------------------------

S = {}


def preparer():
    S["voix"] = texte("On copie une voix.", 66)
    S["visage"] = texte("On copie un visage.", 66)
    S["billet_txt"] = texte("On copie un billet.", 46)
    S["logo"] = texte("Noclone", 210, "serif_it", ROSE, LUEUR_ROSE, suivi=-0.01)
    S["devise"] = texte("Copiez-nous. Vous n’y arriverez pas.", 34, "sans_m", ENCRE)
    S["cap_accueil"] = texte("Une banque en ligne, pensée contre la fraude.", 28, "sans_m", ENCRE)
    S["f1a"] = texte("Votre empreinte.", 60)
    S["f1b"] = texte("Pas de mot de passe à voler.", 28, "sans", ATT)
    S["f2a"] = texte("Un faux conseiller\nvous presse ?", 50, interligne=1.05)
    S["f2b"] = texte("Le virement attend. Vous annulez.", 26, "sans", ATT)
    S["f3a"] = texte("Le Check.", 60)
    S["f3b"] = texte("Une demande non signée\nse repère tout de suite.", 26, "sans", ATT)
    S["f4a"] = texte("Code habituel", 26, "sans", ATT)
    S["f4b"] = texte("8 420,00 $", 84, "serif", ENCRE, LUEUR, suivi=-0.03)
    S["f4c"] = texte("Code de détresse", 26, "sans", (255, 190, 180))
    S["f4d"] = texte("37,12 $", 84, "serif", ROSE, LUEUR_ROSE, suivi=-0.03)
    S["f4e"] = texte("Sous la menace, un faux compte s’ouvre.", 30)
    S["f5a"] = texte("Votre épargne, derrière un délai.", 46)
    S["b1"] = texte("Un billet fait de lumière.", 54, "serif", ENCRE, LUEUR, suivi=-0.03)
    S["b2"] = texte("Seize photons. Le lire suffit à l’abîmer.", 30)
    S["b3"] = texte("Essayez de le copier.", 44)
    S["b4"] = texte("La copie est démasquée.", 50, "sans_m", ROUGE_CLAIR)
    S["pct_leg"] = texte("de chances qu’un faux billet passe", 28, "sans", ATT)
    S["duo"] = texte("Sur ordinateur. Sur téléphone.", 32)
    S["parade"] = texte("Chaque arnaque a sa parade.", 54)
    S["construit"] = texte("Construit avec", 56, "sans", ATT)
    for nom in ["Next.js", "Supabase", "WebAuthn", "Vercel", "l’API quantique de l’ANU", "GitHub Actions"]:
        S["tech_" + nom] = texte(nom, 56 if len(nom) < 12 else 40)
    S["commits_leg"] = texte("commits en onze semaines", 30, "sans", ATT)
    S["quatre"] = texte("Quatre étudiants.", 64)
    equipe = [("Jeremy Girard", "billet quantique, mise en ligne"), ("Olwen Cravilly-Mitaine", "passkeys, Check, sécurité"),
              ("Adam Benahmed", "virements, composants, CI"), ("Gabriel Lessard", "organisation du projet")]
    S["equipe"] = [(texte(n, 34), texte(r, 22, "sans", ATT)) for n, r in equipe]
    S["chicoutimi"] = texte("Conçu à Chicoutimi.", 70, "serif_it", ENCRE, LUEUR, suivi=-0.02)
    S["uqac"] = texte("UQAC, projet libre 8WEB101", 26, "sans", ATT)
    S["defi"] = texte("Un défi, pour vous :", 42, "sans", ATT)
    S["copiez"] = texte("Copiez-nous.", 96)
    S["copiez_rouge"] = teinter(S["copiez"], ROUGE)
    S["final_url"] = texte("noclone-fawn.vercel.app", 26, "sans_m", ROUGE_CLAIR)
    S["final_leg"] = texte("Une banque fictive conçue contre la fraude.", 26, "sans", ATT)
    S["voix_r"] = teinter(S["voix"], ROUGE)
    S["visage_r"] = teinter(S["visage"], ROUGE)
    S["billet_petit"] = redim(BILLET, 300)
    S["billet_moyen"] = redim(BILLET, 520)


def nombre(n, taille=170, couleur=ENCRE, lueur=LUEUR):
    return texte(n, taille, "serif", couleur, lueur, suivi=-0.03)


NOMBRES = {}


def nombre_cache(n, **kw):
    cle = (n, tuple(sorted(kw.items())))
    if cle not in NOMBRES:
        NOMBRES[cle] = nombre(n, **kw)
    return NOMBRES[cle]


# ---------------------------------------------------------------------------
# Les plans
# ---------------------------------------------------------------------------

def plan_intro(f, t):
    # un fin trait rouge se dessine, comme un signal
    if t < 2.0:
        p = ease(prog(t, 0.3, 1.0))
        a = 1 - prog(t, 1.6, 0.35)
        l = int(560 * p)
        if l > 2 and a > 0:
            cv2.line(f, (W // 2 - l // 2, H // 2), (W // 2 + l // 2, H // 2), tuple(int(c * a) for c in ROUGE), 2, cv2.LINE_AA)
    # la voix, puis ses clones qui s'écartent à la verticale
    if 2.0 <= t < 4.0:
        e = ease(prog(t, 2.8, 0.9))
        for k in range(1, 6):
            for sgn in (-1, 1):
                coller(f, S["voix_r"], W / 2, H / 2 + sgn * k * 64 * e, 0.5 * (0.7 ** k) * e)
        apparition_montante(f, S["voix"], W / 2, H / 2, t, 2.0)
    # le visage, et ses clones à l'horizontale
    if 4.0 <= t < 6.0:
        e = ease(prog(t, 4.8, 0.9))
        for k in range(1, 5):
            for sgn in (-1, 1):
                coller(f, S["visage_r"], W / 2 + sgn * k * 150 * e, H / 2, 0.5 * (0.65 ** k) * e)
        apparition_montante(f, S["visage"], W / 2, H / 2, t, 4.0)
    # le billet, collé encore et encore
    if 6.0 <= t < 7.75:
        positions = [(0, 0), (-1, -1), (1, 1), (1, -1), (-1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)]
        for i, (gx, gy) in enumerate(positions):
            ti = 6.0 + i * 0.14
            if t >= ti:
                p = ease(prog(t, ti, 0.18))
                coller(f, S["billet_petit"], W / 2 + gx * 330, H / 2 + 25 + gy * 175, p, 1.15 - 0.15 * p)
        coller(f, S["billet_txt"], W / 2, 70, ease(prog(t, 6.3, 0.3)))
    return f


def plan_logo(f, t):
    # les billets copiés s'envolent
    if t < 8.7:
        p = ease(prog(t, 8.0, 0.7))
        positions = [(0, 0), (-1, -1), (1, 1), (1, -1), (-1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)]
        for gx, gy in positions[1:]:
            coller(f, S["billet_petit"], W / 2 + gx * 330 * (1 + 2.2 * p), H / 2 + 25 + gy * 175 * (1 + 2.2 * p), 1 - p)
    # le logo se dévoile par le bas, puis un reflet le traverse
    s = S["logo"]
    p_sweep = prog(t, 8.35, 0.9)
    if 0 < p_sweep < 1:
        s = balayage(s, p_sweep)
    ech = 1.06 - 0.06 * ease(prog(t, 8.0, 1.2))
    apparition_montante(f, s, W / 2, H / 2 - 40, t, 8.0, 0.5, ech=ech)
    apparition_montante(f, S["devise"], W / 2, H / 2 + 110, t, 8.9, 0.45)
    return f


def plan_ordinateur(f, t):
    # De 10 à 16 s, l'accueil filmé, puis la caméra plonge dans l'écran
    p_in = ease(prog(t, 10.0, 0.9))
    rot = 0.55 * (1 - ease(prog(t, 10.0, 1.6)))
    idx = (t - 10.0) * FPS * 1.05 + 5
    ecran = R["accueil_defile"].img(idx)
    zoom = 1.0 + 2.3 * ease_io(prog(t, 14.2, 1.6)) ** 1.6
    largeur = 820 * zoom
    cy = 330 + (1 - p_in) * 60 + (zoom - 1) * 15
    ordinateur(f, ecran, W / 2, cy, largeur, rot, p_in)
    a_cap = ease(prog(t, 10.9, 0.4)) * (1 - prog(t, 13.9, 0.3))
    if a_cap > 0:
        apparition_montante(f, S["cap_accueil"], W / 2, 660, t, 10.9, a=a_cap)
    return f


def empreinte(f, cx, cy, t, t0):
    """Arcs concentriques qui se dessinent, comme une empreinte digitale stylisée."""
    for i in range(9):
        r = 26 + i * 17
        debut = 200 + 25 * math.sin(i * 1.7)
        etendue = 250 - i * 6
        p = ease(prog(t, t0 + i * 0.05, 0.7))
        rot = (t - t0) * (12 if i % 2 else -9)
        couleur = ROUGE_CLAIR if i in (3, 6) else ENCRE
        a = p * (0.9 if i in (3, 6) else 0.55)
        c = tuple(int(v * a) for v in couleur)
        cv2.ellipse(f, (int(cx), int(cy)), (r, int(r * 1.22)), rot, debut, debut + etendue * p, c, 3, cv2.LINE_AA)


def plan_protections(f, t):
    if t < 18.0:  # empreinte
        empreinte(f, 360, 360, t, 16.0)
        apparition_montante(f, S["f1a"], 870, 330, t, 16.25)
        apparition_montante(f, S["f1b"], 870, 400, t, 16.55)
    elif t < 20.0:  # virement en attente
        rot = 0.45 * (1 - ease(prog(t, 18.0, 0.8)))
        e = ease(prog(t, 18.0, 0.5))
        s = redim(APERCU_DELAI, 600)
        plaquer(f, s, quad_perspective(870 + (1 - e) * 120, 360, 600, s.shape[0], -rot), e)
        apparition_montante(f, S["f2a"], 330, 320, t, 18.15)
        apparition_montante(f, S["f2b"], 330, 420, t, 18.45)
        # un anneau attire l'œil sur le bouton d'annulation
        p = prog(t, 19.0, 0.6)
        if 0 < p < 1:
            ax, ay = 870 - 300 + int(600 * 0.13), 360 - s.shape[0] // 2 + int(s.shape[0] * 0.8)
            c = tuple(int(v * (1 - p)) for v in ROUGE_CLAIR)
            cv2.ellipse(f, (ax, ay), (int(80 + 60 * p), int(26 + 20 * p)), 0, 0, 360, c, 2, cv2.LINE_AA)
    elif t < 22.0:  # le Check
        e = ease(prog(t, 20.0, 0.55))
        s = redim(APERCU_CHECK, 600)
        coller(f, s, 430 - (1 - e) * 160, 360, e)
        apparition_montante(f, S["f3a"], 960, 320, t, 20.2)
        apparition_montante(f, S["f3b"], 960, 410, t, 20.5)
    elif t < 24.0:  # code de détresse, écran partagé
        p = ease(prog(t, 22.0, 0.45))
        demi = int(W / 2 * p)
        f[:, W // 2 : W // 2 + demi] = (f[:, W // 2 : W // 2 + demi].astype(np.float32) * 0.4 + np.array([60, 6, 4]) * 0.6).astype(np.uint8)
        cv2.line(f, (W // 2, 120), (W // 2, int(120 + 380 * p)), (90, 90, 90), 1, cv2.LINE_AA)
        apparition_montante(f, S["f4a"], W / 4, 250, t, 22.1)
        apparition_montante(f, S["f4b"], W / 4, 330, t, 22.2)
        apparition_montante(f, S["f4c"], 3 * W / 4, 250, t, 22.45)
        apparition_montante(f, S["f4d"], 3 * W / 4, 330, t, 22.55)
        apparition_montante(f, S["f4e"], W / 2, 560, t, 22.9)
    else:  # coffre
        e = ease(prog(t, 24.0, 0.5))
        coller(f, redim(APERCU_COFFRE, 640), W / 2, 400, e, 0.92 + 0.08 * e + 0.02 * prog(t, 24.0, 2.0))
        apparition_montante(f, S["f5a"], W / 2, 150, t, 24.1)
    return f


def plan_billet(f, t):
    if t < 30.0:
        # le héros du billet en plein écran, avec une lente poussée et des bandes de cinéma
        img = R["billet_heros"].img((t - 26.0) * FPS)
        ech = 1.0 + 0.07 * prog(t, 26.0, 4.0)
        w, h = int(W * ech), int(W * ech * 900 / 1440)
        im = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
        y0 = (h - H) // 2
        x0 = (w - W) // 2
        f[:] = im[y0 : y0 + H, x0 : x0 + W]
        f[:] = (f.astype(np.float32) * ease(prog(t, 26.0, 0.6))).astype(np.uint8)
        bande = int(46 * ease(prog(t, 26.0, 0.8)))
        f[:bande] = 0
        f[H - bande :] = 0
        apparition_montante(f, S["b1"], 360, 610, t, 27.0)
    else:
        idx = 40 + (t - 30.0) * FPS * 1.35
        e = ease(prog(t, 30.0, 0.5))
        fenetre(f, R["billet_parcours"].img(idx), W / 2, 330 + (1 - e) * 40, 940, e, 1.0, rot=0.18 * (1 - prog(t, 30.0, 4.0)))
        apparition_montante(f, S["b2"], W / 2, 655, t, 30.6)
    return f


def plan_demo(f, t):
    if t < 39.6:
        idx = 20 + (t - 34.0) * FPS * 1.72
        e = ease(prog(t, 34.0, 0.5))
        img = R["billet_demo"].img(idx)
        crop = img[30:720, 130:1310]
        zoom = 1.0 + 0.06 * prog(t, 34.0, 5.6)
        fenetre(f, crop, W / 2, 405, 950, e, zoom)
        if t < 37.0:
            apparition_montante(f, S["b3"], W / 2, 62, t, 34.3, a=1 - prog(t, 36.7, 0.3))
        else:
            apparition_montante(f, S["b4"], W / 2, 62, t, 38.7)
    elif t < 41.75:
        # compte à rebours de 100 % à 1 % pendant le roulement de claps
        p = ease_io(prog(t, 39.6, 1.5))
        v = int(round(100 - 99 * p))
        s = nombre_cache(f"{v} %", taille=190, couleur=ENCRE if v > 1 else ROSE)
        coller(f, s, W / 2, 320, ease(prog(t, 39.6, 0.2)))
        apparition_montante(f, S["pct_leg"], W / 2, 470, t, 40.2)
    return f


def plan_appareils(f, t):
    e1 = ease(prog(t, 42.0, 0.6))
    e2 = ease(prog(t, 42.25, 0.6))
    ordinateur(f, R["billet_heros"].img(30 + (t - 42.0) * FPS), 540 - (1 - e1) * 200, 330, 760, 0.12, e1)
    telephone(f, R["billet_mobile"].img((t - 42.0) * FPS), 1010, 360 + (1 - e2) * 300, 500, e2)
    apparition_montante(f, S["duo"], W / 2, 655, t, 43.0)
    return f


TUILES = None


def tuiles():
    """Images de la mosaïque, des captures du vrai site recadrées en 16 par 10."""
    global TUILES
    if TUILES is None:
        sources = [("accueil_defile", 0), ("billet_heros", 40), ("billet_parcours", 120), ("billet_demo", 150),
                   ("billet_verdict", 100), ("billet_chiffres", 140), ("billet_parcours", 200), ("accueil_defile", 140),
                   ("billet_demo", 300), ("billet_parcours", 60), ("billet_verdict", 10), ("billet_heros", 100)]
        TUILES = [cv2.resize(R[n].img(i), (360, 225), interpolation=cv2.INTER_AREA) for n, i in sources]
        extra = [cv2.resize(np.ascontiguousarray(CONNEXION), (360, 225), interpolation=cv2.INTER_AREA)]
        for ap in (APERCU_DELAI, APERCU_CHECK, APERCU_COFFRE, APERCU_DETRESSE):
            c = np.zeros((225, 360, 3), np.uint8) + 18
            r = redim(ap, 330)
            r = r[: min(r.shape[0], 205)]
            y = (225 - r.shape[0]) // 2
            m = r[..., 3:4].astype(np.float32) / 255
            c[y : y + r.shape[0], 15 : 345] = (c[y : y + r.shape[0], 15:345] * (1 - m) + r[..., :3] * m).astype(np.uint8)
            extra.append(c)
        TUILES += extra
    return TUILES


def plan_mosaique(f, t):
    # un mur de captures posé en perspective, qui défile lentement
    ts = tuiles()
    cols, lignes = 4, 5
    tw, th, ec = 360, 225, 22
    toile = np.zeros((lignes * (th + ec) + 400, cols * (tw + ec), 3), np.uint8)
    for r in range(lignes + 2):
        for c in range(cols):
            k = (r * cols + c + r) % len(ts)
            y = r * (th + ec)
            if y + th <= toile.shape[0]:
                toile[y : y + th, c * (tw + ec) : c * (tw + ec) + tw] = ts[k]
    decal = int((t - 46.0) * 55)
    vue = toile[decal : decal + 1000]
    quad = np.float32([[180, -160], [1240, -60], [1180, 880], [60, 760]])
    e = ease(prog(t, 46.0, 0.5))
    plaquer(f, vue, quad, 0.85 * e)
    f[:] = (f.astype(np.float32) * (1 - 0.45 * prog(t, 46.4, 0.4))).astype(np.uint8)
    apparition_montante(f, S["parade"], W / 2, H / 2, t, 46.5)
    return f


TECHS = ["Next.js", "Supabase", "WebAuthn", "Vercel", "l’API quantique de l’ANU", "GitHub Actions"]


def plan_techs(f, t):
    a = ease(prog(t, 50.0, 0.4))
    s = S["construit"]
    coller(f, s, 620 - s.shape[1] / 2, H / 2, a)
    i = min(int(t - 50.0), len(TECHS) - 1)
    dt = (t - 50.0) - i
    mot = S["tech_" + TECHS[i]]
    bande = (H // 2 - 50, H // 2 + 50)
    entree = ease(prog(dt, 0.0, 0.32))
    sortie = ease(prog(dt, 0.82, 0.18)) if i < len(TECHS) - 1 else 0
    y = H / 2 + (1 - entree) * 70 - sortie * 70
    coller(f, mot, 650 + mot.shape[1] / 2, y, 1 - sortie, clip=bande)
    return f


def plan_commits(f, t):
    p = ease_io(prog(t, 56.0, 1.2))
    v = int(round(363 * p))
    coller(f, nombre_cache(str(v), taille=190), W / 2, 300, ease(prog(t, 56.0, 0.2)))
    apparition_montante(f, S["commits_leg"], W / 2, 450, t, 56.5)
    return f


def plan_equipe(f, t):
    if t < 64.0:
        haut = 150 - 30 * ease(prog(t, 59.0, 0.5))
        apparition_montante(f, S["quatre"], W / 2, haut, t, 58.0)
        for i, (nom, role) in enumerate(S["equipe"]):
            cx = W / 2 + (-1 if i % 2 == 0 else 1) * 270
            cy = 330 + (i // 2) * 150
            t0 = 59.0 + i * 0.5
            apparition_montante(f, nom, cx, cy, t, t0)
            apparition_montante(f, role, cx, cy + 46, t, t0 + 0.15)
            if t >= t0:
                l = int(90 * ease(prog(t, t0, 0.5)))
                cv2.line(f, (int(cx - l), int(cy - 40)), (int(cx + l), int(cy - 40)), ROUGE, 2, cv2.LINE_AA)
    elif t < 68.0:
        s = S["chicoutimi"]
        p = prog(t, 64.6, 1.0)
        if 0 < p < 1:
            s = balayage(s, p, force=110)
        apparition_montante(f, s, W / 2, 320, t, 64.0)
        apparition_montante(f, S["uqac"], W / 2, 420, t, 64.6)
    else:
        e = ease(prog(t, 68.0, 0.8))
        coller(f, S["billet_moyen"], W / 2, 410 + (1 - e) * 40, e, 0.94 + 0.06 * e)
        apparition_montante(f, S["defi"], W / 2, 190, t, 68.2)
    return f


def plan_finale(f, t):
    if t < 73.75:
        # « Copiez-nous. » et ses clones qui envahissent l'écran
        n = int(2 + 22 * prog(t, 70.4, 3.2) ** 1.4)
        r = np.random.default_rng(3)
        for k in range(n):
            x = r.uniform(80, W - 80)
            y = r.uniform(60, H - 60)
            ech = r.uniform(0.35, 0.8)
            coller(f, S["copiez_rouge"], x, y, 0.35 * (1 - k / (n + 4)), ech)
        apparition_montante(f, S["copiez"], W / 2, H / 2, t, 70.0)
        if t > 73.0:
            g = np.random.default_rng(int(t * 1000))
            for _ in range(10):
                y0 = int(g.integers(0, H - 40)); h = int(g.integers(4, 36))
                f[y0 : y0 + h] = np.roll(f[y0 : y0 + h], int(g.integers(-40, 40)), axis=1)
            f[..., 0] = np.roll(f[..., 0], 8, axis=1)
    elif t < 74.0:
        f[:] = 0
    elif t < 76.6:
        # Les lettres de « Vous n'y arriverez pas. » se resserrent
        p = ease(prog(t, 74.0, 1.1))
        suivi = 0.25 * (1 - p) - 0.03
        s = texte("Vous n’y arriverez pas.", 84, "serif", ROSE, LUEUR_ROUGE, suivi=round(suivi, 3))
        coller(f, s, W / 2, H / 2, ease(prog(t, 74.0, 0.25)) * (1 - prog(t, 76.3, 0.3)))
    else:
        s = S["logo"]
        p = prog(t, 80.0, 1.0)
        if 0 < p < 1:
            s = balayage(s, p, force=170)
        apparition_montante(f, s, W / 2, 300, t, 76.6, 0.6)
        apparition_montante(f, S["final_leg"], W / 2, 450, t, 77.3)
        apparition_montante(f, S["final_url"], W / 2, 500, t, 77.9)
    return f


PLANS = [(0.0, 8.0, plan_intro), (8.0, 10.0, plan_logo), (10.0, 16.0, plan_ordinateur), (16.0, 26.0, plan_protections),
         (26.0, 34.0, plan_billet), (34.0, 42.0, plan_demo), (42.0, 46.0, plan_appareils), (46.0, 50.0, plan_mosaique),
         (50.0, 56.0, plan_techs), (56.0, 58.0, plan_commits), (58.0, 70.0, plan_equipe), (70.0, DUREE, plan_finale)]


def image(t):
    k = 1.0 + 0.25 * bosse(t)
    for tc, force in IMPACTS.items():
        if 0 <= t - tc < 1.0:
            k += 0.8 * force * math.exp(-(t - tc) / 0.3)
    if any(a <= t < b for a, b in SILENCES):
        return np.zeros((H, W, 3), np.uint8)
    f = fond(t, k)
    for a, b, fn in PLANS:
        if a <= t < b:
            f = fn(f, t)
            break
    # petite bosse de caméra sur chaque grosse caisse
    bz = bosse(t)
    if bz > 0.02:
        e = 1 + 0.012 * bz
        M = np.float32([[e, 0, (1 - e) * W / 2], [0, e, (1 - e) * H / 2]])
        f = cv2.warpAffine(f, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
    for tc, force in IMPACTS.items():
        d = t - tc
        if 0 <= d < 0.4:
            fl = force * math.exp(-d / 0.08) * 0.6
            f = (f.astype(np.float32) * (1 - fl) + 255 * fl).astype(np.uint8)
    f = finition(f, t)
    fondu = min(1.0, t / 0.6, max(0.0, (DUREE - t) / 1.5))
    if fondu < 1:
        f = (f.astype(np.float32) * fondu).astype(np.uint8)
    return f


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "images"
    preparer()
    if mode == "images":
        instants = [float(x) for x in sys.argv[2:]] or [3.3, 5.2, 7.2, 8.6, 9.5, 11.5, 15.0, 17.0, 19.2, 21.0, 23.0, 25.0,
                                                         28.0, 32.0, 36.0, 39.0, 40.6, 43.5, 47.5, 52.3, 56.8, 61.0, 65.5,
                                                         69.0, 72.5, 75.0, 79.0, 80.4]
        for t in instants:
            Image.fromarray(image(t)).save(f"{ICI}/p2_{t:05.2f}.jpg", quality=88)
        return
    n = int(round(DUREE * FPS))
    tmp = f"{ICI}/pub2.tmp.mp4"
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", tmp],
        stdin=subprocess.PIPE)
    for i in range(n):
        proc.stdin.write(np.ascontiguousarray(image(i / FPS)).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit("ffmpeg a échoué")
    os.replace(tmp, f"{ICI}/pub2.mp4")
    print("pub rendue", n, "images")


if __name__ == "__main__":
    main()
