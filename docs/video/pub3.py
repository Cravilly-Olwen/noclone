"""Pub Noclone calée sur « Morocco » (117 BPM), à partir d'une mesure avant le verse 2.

La mesure 0 est une amorce calme et le kick entre à la mesure 1.
La basse s'arrête aux mesures 16 et 32, et la fin en quatre coups commence à la mesure 37.
python3 pub3.py images 12.5 40 rend des images fixes, python3 pub3.py rendu rend la pub.
"""
import math
import os
import subprocess
import sys

import cv2
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pub2 as P
from pub2 import (ATT, ENCRE, FPS, H, LUEUR_ROUGE, R, ROSE, ROUGE, ROUGE_CLAIR, S, TECHS, W, APERCU_CHECK,
                  APERCU_COFFRE, APERCU_DELAI, apparition_montante, balayage, coller, ease, ease_io, empreinte, fenetre,
                  finition, fond, nombre_cache, ordinateur, plaquer, prog, quad_perspective, redim, telephone, texte)

ICI = os.path.dirname(os.path.abspath(__file__))
DUREE = 84.3
BAR = 4 * 60 / 117.0
BEAT = BAR / 4


def m(n):
    return n * BAR


# ---------------------------------------------------------------------------
# Plans, en mesures
# ---------------------------------------------------------------------------

def plan_amorce(f, t):
    p = ease(prog(t, 0.25, 1.1))
    a = 1 - prog(t, m(1) - 0.4, 0.3)
    l = int(560 * p)
    if l > 2 and a > 0:
        cv2.line(f, (W // 2 - l // 2, H // 2), (W // 2 + l // 2, H // 2), tuple(int(c * a) for c in ROUGE), 2, cv2.LINE_AA)


def glitch(f, t, graine):
    g = np.random.default_rng(int(t * 1000) + graine)
    for _ in range(10):
        y0 = int(g.integers(0, H - 40)); h = int(g.integers(4, 36))
        f[y0 : y0 + h] = np.roll(f[y0 : y0 + h], int(g.integers(-40, 40)), axis=1)
    f[..., 0] = np.roll(f[..., 0], 8, axis=1)


def plan_intro(f, t):
    t1, t2, t3 = m(1), m(2), m(3)
    if t < t2:
        e = ease(prog(t, t1 + 0.3, 0.8))
        for k in range(1, 6):
            for sgn in (-1, 1):
                coller(f, S["voix_r"], W / 2, H / 2 + sgn * k * 64 * e, 0.5 * (0.7 ** k) * e)
        apparition_montante(f, S["voix"], W / 2, H / 2, t, t1, 0.4)
    elif t < t3:
        e = ease(prog(t, t2 + 0.3, 0.8))
        for k in range(1, 5):
            for sgn in (-1, 1):
                coller(f, S["visage_r"], W / 2 + sgn * k * 150 * e, H / 2, 0.5 * (0.65 ** k) * e)
        apparition_montante(f, S["visage"], W / 2, H / 2, t, t2, 0.4)
    else:
        positions = [(0, 0), (-1, -1), (1, 1), (1, -1), (-1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)]
        for i, (gx, gy) in enumerate(positions):
            ti = t3 + i * BEAT / 3
            if t >= ti:
                p = ease(prog(t, ti, 0.16))
                coller(f, S["billet_petit"], W / 2 + gx * 330, H / 2 + 25 + gy * 175, p, 1.15 - 0.15 * p)
        coller(f, S["billet_txt"], W / 2, 70, ease(prog(t, t3 + 0.1, 0.3)))
        if t > m(4) - 0.3:
            glitch(f, t, 1)


def plan_logo(f, t):
    t0 = m(4)
    p = ease(prog(t, t0, 0.6))
    if p < 1:
        positions = [(-1, -1), (1, 1), (1, -1), (-1, 1), (0, -1), (0, 1), (-1, 0), (1, 0)]
        for gx, gy in positions:
            coller(f, S["billet_petit"], W / 2 + gx * 330 * (1 + 2.2 * p), H / 2 + 25 + gy * 175 * (1 + 2.2 * p), 1 - p)
    s = S["logo"]
    ps = prog(t, t0 + 0.3, 0.9)
    if 0 < ps < 1:
        s = balayage(s, ps)
    apparition_montante(f, s, W / 2, H / 2 - 40, t, t0, 0.45, ech=1.06 - 0.06 * ease(prog(t, t0, 1.2)))
    apparition_montante(f, S["devise"], W / 2, H / 2 + 110, t, t0 + 2 * BEAT, 0.4)


def plan_ordinateur(f, t):
    t0, fin = m(5), m(7)
    p_in = ease(prog(t, t0, 0.8))
    rot = 0.55 * (1 - ease(prog(t, t0, 1.4)))
    ecran = R["accueil_defile"].img(5 + (t - t0) * FPS * 1.1)
    zoom = 1.0 + 2.3 * ease_io(prog(t, fin - 1.3, 1.2)) ** 1.6
    ordinateur(f, ecran, W / 2, 330 + (1 - p_in) * 60 + (zoom - 1) * 15, 820 * zoom, rot, p_in)
    a_cap = 1 - prog(t, fin - 1.45, 0.3)
    if a_cap > 0:
        apparition_montante(f, S["cap_accueil"], W / 2, 660, t, t0 + 2 * BEAT, a=a_cap)


def plan_protections(f, t):
    k = min(int((t - m(7)) / BAR), 4)
    t0 = m(7 + k)
    if k == 0:
        empreinte(f, 360, 360, t, t0)
        apparition_montante(f, S["f1a"], 870, 330, t, t0 + 0.2)
        apparition_montante(f, S["f1b"], 870, 400, t, t0 + 0.5)
    elif k == 1:
        rot = 0.45 * (1 - ease(prog(t, t0, 0.8)))
        e = ease(prog(t, t0, 0.5))
        s = redim(APERCU_DELAI, 600)
        plaquer(f, s, quad_perspective(870 + (1 - e) * 120, 360, 600, s.shape[0], -rot), e)
        apparition_montante(f, S["f2a"], 330, 320, t, t0 + 0.15)
        apparition_montante(f, S["f2b"], 330, 420, t, t0 + 0.45)
        p = prog(t, t0 + 2 * BEAT, 0.6)
        if 0 < p < 1:
            ax, ay = 870 - 300 + int(600 * 0.13), 360 - s.shape[0] // 2 + int(s.shape[0] * 0.8)
            c = tuple(int(v * (1 - p)) for v in ROUGE_CLAIR)
            cv2.ellipse(f, (ax, ay), (int(80 + 60 * p), int(26 + 20 * p)), 0, 0, 360, c, 2, cv2.LINE_AA)
    elif k == 2:
        e = ease(prog(t, t0, 0.55))
        coller(f, redim(APERCU_CHECK, 600), 430 - (1 - e) * 160, 360, e)
        apparition_montante(f, S["f3a"], 960, 320, t, t0 + 0.2)
        apparition_montante(f, S["f3b"], 960, 410, t, t0 + 0.5)
    elif k == 3:
        p = ease(prog(t, t0, 0.45))
        demi = int(W / 2 * p)
        f[:, W // 2 : W // 2 + demi] = (f[:, W // 2 : W // 2 + demi].astype(np.float32) * 0.4 + np.array([60, 6, 4]) * 0.6).astype(np.uint8)
        cv2.line(f, (W // 2, 120), (W // 2, int(120 + 380 * p)), (90, 90, 90), 1, cv2.LINE_AA)
        apparition_montante(f, S["f4a"], W / 4, 250, t, t0 + 0.1)
        apparition_montante(f, S["f4b"], W / 4, 330, t, t0 + 0.2)
        apparition_montante(f, S["f4c"], 3 * W / 4, 250, t, t0 + BEAT)
        apparition_montante(f, S["f4d"], 3 * W / 4, 330, t, t0 + BEAT + 0.1)
        apparition_montante(f, S["f4e"], W / 2, 560, t, t0 + 2 * BEAT)
    else:
        e = ease(prog(t, t0, 0.5))
        coller(f, redim(APERCU_COFFRE, 640), W / 2, 400, e, 0.92 + 0.08 * e + 0.02 * prog(t, t0, 2.0))
        apparition_montante(f, S["f5a"], W / 2, 150, t, t0 + 0.1)


def plan_heros(f, t):
    t0 = m(12)
    img = R["billet_heros"].img(20 + (t - t0) * FPS)
    ech = 1.0 + 0.07 * prog(t, t0, BAR)
    w, h = int(W * ech), int(W * ech * 900 / 1440)
    im = cv2.resize(img, (w, h), interpolation=cv2.INTER_AREA)
    y0, x0 = (h - H) // 2, (w - W) // 2
    f[:] = (im[y0 : y0 + H, x0 : x0 + W].astype(np.float32) * ease(prog(t, t0, 0.3))).astype(np.uint8)
    bande = int(46 * ease(prog(t, t0, 0.5)))
    f[:bande] = 0
    f[H - bande :] = 0
    apparition_montante(f, S["b1"], 360, 610, t, t0 + 2 * BEAT)


def plan_demo(f, t):
    t0, revele = m(13), m(15)
    vitesse = (250 - 20) / ((revele - t0) * FPS)
    img = R["billet_demo"].img(20 + (t - t0) * FPS * vitesse)
    crop = img[30:720, 130:1310]
    fenetre(f, crop, W / 2, 405, 950, ease(prog(t, t0, 0.5)), 1.0 + 0.06 * prog(t, t0, 3 * BAR))
    if t < revele:
        apparition_montante(f, S["b3"], W / 2, 62, t, t0 + 0.3, a=1 - prog(t, revele - 0.35, 0.3))
    else:
        apparition_montante(f, S["b4"], W / 2, 62, t, revele)


def plan_compte(f, t):
    t0 = m(16)
    p = ease_io(prog(t, t0 + 0.05, 1.3))
    v = int(round(100 - 99 * p))
    coller(f, nombre_cache(f"{v} %", taille=190, couleur=ENCRE if v > 1 else ROSE), W / 2, 320, ease(prog(t, t0, 0.2)))
    apparition_montante(f, S["pct_leg"], W / 2, 470, t, t0 + BEAT)


def plan_appareils(f, t):
    t0 = m(17)
    e1 = ease(prog(t, t0, 0.6))
    e2 = ease(prog(t, t0 + BEAT / 2, 0.6))
    ordinateur(f, R["billet_heros"].img(30 + (t - t0) * FPS), 540 - (1 - e1) * 200, 330, 760, 0.12, e1)
    telephone(f, R["billet_mobile"].img((t - t0) * FPS), 1010, 360 + (1 - e2) * 300, 500, e2)
    apparition_montante(f, S["duo"], W / 2, 655, t, t0 + 2 * BEAT)


def plan_parcours(f, t):
    t0 = m(19)
    e = ease(prog(t, t0, 0.5))
    fenetre(f, R["billet_parcours"].img(40 + (t - t0) * FPS * 1.35), W / 2, 330 + (1 - e) * 40, 940, e, 1.0,
            rot=0.18 * (1 - prog(t, t0, 2 * BAR)))
    apparition_montante(f, S["b2"], W / 2, 655, t, t0 + 2 * BEAT)


def plan_mosaique(f, t):
    t0 = m(21)
    ts = P.tuiles()
    cols, lignes = 4, 5
    tw, th, ec = 360, 225, 22
    toile = np.zeros((lignes * (th + ec) + 400, cols * (tw + ec), 3), np.uint8)
    for r in range(lignes + 2):
        for c in range(cols):
            y = r * (th + ec)
            if y + th <= toile.shape[0]:
                toile[y : y + th, c * (tw + ec) : c * (tw + ec) + tw] = ts[(r * cols + c + r) % len(ts)]
    decal = int((t - t0) * 55)
    quad = np.float32([[180, -160], [1240, -60], [1180, 880], [60, 760]])
    plaquer(f, toile[decal : decal + 1000], quad, 0.85 * ease(prog(t, t0, 0.5)))
    f[:] = (f.astype(np.float32) * (1 - 0.45 * prog(t, t0 + 0.4, 0.4))).astype(np.uint8)
    apparition_montante(f, S["parade"], W / 2, H / 2, t, t0 + 2 * BEAT)


def plan_techs(f, t):
    t0 = m(23)
    coller(f, S["construit"], 620 - S["construit"].shape[1] / 2, H / 2, ease(prog(t, t0, 0.4)))
    pas = 2 * BEAT
    i = min(int((t - t0) / pas), len(TECHS) - 1)
    dt = (t - t0) - i * pas
    mot = S["tech_" + TECHS[i]]
    entree = ease(prog(dt, 0.0, 0.3))
    sortie = ease(prog(dt, pas - 0.18, 0.18)) if i < len(TECHS) - 1 else 0
    coller(f, mot, 650 + mot.shape[1] / 2, H / 2 + (1 - entree) * 70 - sortie * 70, 1 - sortie,
           clip=(H // 2 - 50, H // 2 + 50))


def plan_commits(f, t):
    t0 = m(26)
    p = ease_io(prog(t, t0, 1.2))
    coller(f, nombre_cache(str(int(round(363 * p))), taille=190), W / 2, 300, ease(prog(t, t0, 0.2)))
    apparition_montante(f, S["commits_leg"], W / 2, 450, t, t0 + BEAT)


def plan_equipe(f, t):
    t0 = m(27)
    if t < m(30):
        haut = 150 - 30 * ease(prog(t, t0 + 2 * BEAT, 0.5))
        apparition_montante(f, S["quatre"], W / 2, haut, t, t0)
        for i, (nom, role) in enumerate(S["equipe"]):
            cx = W / 2 + (-1 if i % 2 == 0 else 1) * 270
            cy = 330 + (i // 2) * 150
            ti = t0 + 2 * BEAT + i * BEAT
            apparition_montante(f, nom, cx, cy, t, ti)
            apparition_montante(f, role, cx, cy + 46, t, ti + 0.15)
            if t >= ti:
                l = int(90 * ease(prog(t, ti, 0.5)))
                cv2.line(f, (int(cx - l), int(cy - 40)), (int(cx + l), int(cy - 40)), ROUGE, 2, cv2.LINE_AA)
    else:
        t1 = m(30)
        e = ease(prog(t, t1, 0.6))
        coller(f, S["billet_moyen"], W / 2, 410 + (1 - e) * 40, e, 0.94 + 0.06 * e)
        apparition_montante(f, S["defi"], W / 2, 190, t, t1 + 0.15)


def plan_copiez(f, t):
    t0 = m(31)
    n = int(2 + 22 * prog(t, t0 + 0.4, 2 * BAR - 0.9) ** 1.4)
    r = np.random.default_rng(3)
    for k in range(n):
        x, y, ech = r.uniform(80, W - 80), r.uniform(60, H - 60), r.uniform(0.35, 0.8)
        coller(f, S["copiez_rouge"], x, y, 0.35 * (1 - k / (n + 4)), ech)
    apparition_montante(f, S["copiez"], W / 2, H / 2, t, t0)
    if t > m(33) - 0.75:
        glitch(f, t, 2)


VOUS = {}


def plan_vous(f, t):
    t0 = m(33)
    p = ease(prog(t, t0, 1.1))
    suivi = round(0.25 * (1 - p) - 0.03, 3)
    if suivi not in VOUS:
        VOUS[suivi] = texte("Vous n’y arriverez pas.", 84, "serif", ROSE, LUEUR_ROUGE, suivi=suivi)
    coller(f, VOUS[suivi], W / 2, H / 2, ease(prog(t, t0, 0.25)) * (1 - prog(t, m(35) - 0.3, 0.3)))


def plan_fin(f, t):
    t0 = m(35)
    s = S["logo"]
    for debut, duree, force in ((t0 + 0.3, 0.9, 140), (m(40), 1.0, 170)):
        p = prog(t, debut, duree)
        if 0 < p < 1:
            s = balayage(s, p, force=force)
    y_logo = H / 2 - 20 - 75 * ease_io(prog(t, m(37), 0.8))
    apparition_montante(f, s, W / 2, y_logo, t, t0, 0.6)
    apparition_montante(f, S["final_leg"], W / 2, 420, t, m(37) + 0.2)
    apparition_montante(f, S["final_url"], W / 2, 468, t, m(38))
    apparition_montante(f, S["signature"], W / 2, 610, t, m(39))


PLANS = [(0, 1, plan_amorce), (1, 4, plan_intro), (4, 5, plan_logo), (5, 7, plan_ordinateur), (7, 12, plan_protections),
         (12, 13, plan_heros), (13, 16, plan_demo), (16, 17, plan_compte), (17, 19, plan_appareils), (19, 21, plan_parcours),
         (21, 23, plan_mosaique), (23, 26, plan_techs), (26, 27, plan_commits), (27, 31, plan_equipe), (31, 33, plan_copiez),
         (33, 35, plan_vous), (35, 99, plan_fin)]

# ---------------------------------------------------------------------------
# Rythme du morceau
# ---------------------------------------------------------------------------

GROOVES = [(m(1), m(16)), (m(17), m(32)), (m(33), m(37))]
KICKS = np.array([k * BEAT for k in range(200) if any(a <= k * BEAT < b for a, b in GROOVES)])
NOIRS = [(m(17) - 0.22, m(17)), (m(33) - 0.22, m(33))]
FLASHS = {m(4): 0.8, m(17): 1.0, m(33): 1.0}
COUPS_FIN = [m(37), m(38), m(39), m(40)]


def bosse(t):
    prec = KICKS[KICKS <= t]
    return math.exp(-(t - prec[-1]) / 0.11) if len(prec) else 0.0


def energie(t):
    if t < m(1) or m(16) <= t < m(17) or m(32) <= t < m(33):
        return 0.65
    if t >= m(37):
        dernier = max(c for c in COUPS_FIN if c <= t)
        return 0.5 + 0.6 * math.exp(-(t - dernier) / 0.9)
    return 1.0


def image(t):
    if any(a <= t < b for a, b in NOIRS):
        return np.zeros((H, W, 3), np.uint8)
    k = energie(t) + 0.25 * bosse(t)
    for tc, force in FLASHS.items():
        if 0 <= t - tc < 1.0:
            k += 0.8 * force * math.exp(-(t - tc) / 0.3)
    f = fond(t, k)
    for a, b, fn in PLANS:
        if m(a) <= t < m(b):
            fn(f, t)
            break
    bz = bosse(t)
    if bz > 0.02:
        e = 1 + 0.012 * bz
        M = np.float32([[e, 0, (1 - e) * W / 2], [0, e, (1 - e) * H / 2]])
        f = cv2.warpAffine(f, M, (W, H), borderMode=cv2.BORDER_REPLICATE)
    for tc, force in FLASHS.items():
        d = t - tc
        if 0 <= d < 0.4:
            fl = force * math.exp(-d / 0.08) * 0.6
            f = (f.astype(np.float32) * (1 - fl) + 255 * fl).astype(np.uint8)
    f = finition(f, t)
    fondu = min(1.0, t / 0.4, max(0.0, (DUREE - 0.2 - t) / 1.8))
    if fondu < 1:
        f = (f.astype(np.float32) * fondu).astype(np.uint8)
    return f


def main():
    mode = sys.argv[1] if len(sys.argv) > 1 else "images"
    P.preparer()
    S["signature"] = texte("Conçu à Chicoutimi, à l’UQAC.", 30, "serif_it", ATT, suivi=-0.01)
    if mode == "images":
        instants = [float(x) for x in sys.argv[2:]]
        for t in instants:
            Image.fromarray(image(t)).save(f"{ICI}/p3_{t:05.2f}.jpg", quality=88)
        return
    n = int(round(DUREE * FPS))
    tmp = f"{ICI}/pub3.tmp.mp4"
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
         "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", tmp],
        stdin=subprocess.PIPE)
    for i in range(n):
        proc.stdin.write(np.ascontiguousarray(image(i / FPS)).tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit("ffmpeg a échoué")
    os.replace(tmp, f"{ICI}/pub3.mp4")
    print("pub rendue", n, "images")


if __name__ == "__main__":
    main()
