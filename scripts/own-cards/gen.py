"""Synthetic camera frames for the card recogniser bench.

usage: python gen.py <seed> <out_dir> [deck:cond ...]
Each set is <deck>-<cond>.bin (N raw 480x640 gray frames) plus .json (ground truth).
Deterministic: every frame has its own RNG from (seed, deck, cond, i).
"""
import glob, json, os, sys, zlib
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

cv2.setNumThreads(1)
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")).replace("\\", "/")
W, H = 480, 640
CARD_H = 700  # working height of a card texture

CONDS = ["basic", "tilt", "rotate", "small", "blur", "dark", "glare", "finger", "texture",
         "recolor", "stroke", "border", "jpeg", "multi", "sideways", "hard"]


def deck_paths(deck):
    if deck == "rws":
        ps = sorted(glob.glob(f"{REPO}/assets/cards/rws1909/*.jpg"))
    else:
        ps = [p for p in sorted(glob.glob(f"{REPO}/apps/web/public/cards/starlog/*.webp")) if "-sm" not in p]
    assert len(ps) == 78, f"{len(ps)} of 78 {deck} cards found: run scripts/fetch-cards.py first (README.md)"
    return [(os.path.splitext(os.path.basename(p))[0], p) for p in ps]


_cache = {}
def card_tex(path):
    if path not in _cache:
        im = np.asarray(Image.open(path).convert("RGB"))
        h, w = im.shape[:2]
        _cache[path] = cv2.resize(im, (round(w * CARD_H / h), CARD_H), interpolation=cv2.INTER_AREA)
    return _cache[path]


# ---- card appearance -------------------------------------------------------
def recolor(im, r, strong=True):
    """New palette per hue, different saturation, gamma and channel mix. Dark key lines stay dark."""
    hsv = cv2.cvtColor(im, cv2.COLOR_RGB2HSV).astype(np.float32)
    h = hsv[..., 0].astype(np.int32)
    k = r.integers(3, 6)
    xs = np.linspace(0, 180, k + 1)
    dv = r.uniform(-0.45, 0.35, k + 1); dv[-1] = dv[0]
    lut = np.interp(np.arange(181), xs, dv)
    sat = hsv[..., 1] / 255
    hsv[..., 2] *= 1 + lut[h] * np.clip(sat * 1.8, 0, 1)
    hsv[..., 0] = (hsv[..., 0] + r.uniform(-40, 40)) % 180
    hsv[..., 1] *= r.uniform(0.1, 1.7)
    out = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2RGB).astype(np.float32) / 255
    mix = np.eye(3) * 0.7 + r.uniform(0, 0.3, (3, 3)); mix /= mix.sum(1, keepdims=True)
    out = out @ mix.T.astype(np.float32)
    return (np.clip(out, 0, 1) ** r.uniform(0.6, 1.7) * 255).astype(np.uint8)


def stroke(im, r):
    """Thicker or thinner key lines."""
    k = int(r.choice([2, 3, 4]))
    ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k))
    return cv2.erode(im, ker) if r.random() < 0.6 else cv2.dilate(im, ker)


FONTS = ["C:/Windows/Fonts/" + f for f in ("georgiab.ttf", "arialbd.ttf", "times.ttf", "impact.ttf", "malgunbd.ttf")]
def is_titled(cid):
    n = cid.split("-")
    return n[0] == "major" or int(n[1]) in (1, 11, 12, 13, 14)


def reborder(im, r, deck, cid):
    """Replace the border and the title band. Returns texture and the scan rect inside it (x0,y0,x1,y1)."""
    h, w = im.shape[:2]
    art = im.copy()
    if deck == "starlog" or is_titled(cid):  # repaint the title band
        y0, y1 = (0.885, 0.955) if deck == "rws" else (0.875, 0.97)
        x0, x1 = 0.055, 0.945
        a, b, c, d = int(y0 * h), int(y1 * h), int(x0 * w), int(x1 * w)
        paper = tuple(int(v) for v in r.uniform(150, 255, 3)) if r.random() < 0.8 else (25, 25, 30)
        pil = Image.fromarray(art); dr = ImageDraw.Draw(pil)
        dr.rectangle([c, a, d, b], fill=paper)
        word = "".join(r.choice(list("ABCDEFGHIKLMNOPRSTUVWY"), int(r.integers(4, 11))))
        f = ImageFont.truetype(str(r.choice(FONTS)), int((b - a) * r.uniform(0.5, 0.95)))
        ink = (20, 15, 15) if sum(paper) > 300 else (240, 230, 200)
        dr.text(((c + d) / 2, (a + b) / 2), word, fill=ink, font=f, anchor="mm")
        art = np.asarray(pil).copy()
    # cut the old border away, then add a new one of another width and colour
    ix, iy = int(0.05 * w), int(0.032 * h)
    core = art[iy:h - iy, ix:w - ix]
    ch, cw = core.shape[:2]
    kind = r.choice(["none", "thin", "wide"])
    b = {"none": 0, "thin": int(0.02 * w), "wide": int(r.uniform(0.07, 0.11) * w)}[str(kind)]
    col = tuple(int(v) for v in (r.uniform(225, 255, 3) if r.random() < 0.7 else r.uniform(0, 90, 3)))
    bt = int(b * r.uniform(0.9, 1.5))
    out = cv2.copyMakeBorder(core, bt, bt, b, b, cv2.BORDER_CONSTANT, value=col)
    # the scan's own outline expressed in the new texture
    rect = (b - ix, bt - iy, b - ix + w, bt - iy + h)
    # a few percent of other aspect ratio
    sx = r.uniform(0.96, 1.04)
    out = cv2.resize(out, (max(8, int(out.shape[1] * sx)), out.shape[0]), interpolation=cv2.INTER_AREA)
    return out, (rect[0] * sx, rect[1], rect[2] * sx, rect[3])


# ---- backgrounds -----------------------------------------------------------
def fnoise(r, h, w, sy, sx, oct=3):
    out = np.zeros((h, w), np.float32); amp = 1.0
    for o in range(oct):
        gh, gw = max(2, int(h / sy * 2 ** o) + 1), max(2, int(w / sx * 2 ** o) + 1)
        out += amp * cv2.resize(r.random((gh, gw), dtype=np.float32), (w, h), interpolation=cv2.INTER_CUBIC); amp *= 0.55
    out -= out.min(); return out / (out.max() + 1e-6)


def background(r, kind, h=H, w=W):
    a, b = r.uniform(30, 240, 3), r.uniform(30, 240, 3)
    if kind == "plain":
        a = r.uniform(20, 250, 3)
        g = fnoise(r, h, w, 500, 500, 1)[..., None]
        im = a + (g - 0.5) * r.uniform(5, 40)
        return np.clip(im + r.normal(0, 2, (h, w, 1)), 0, 255).astype(np.uint8)
    if kind == "wood":
        x = fnoise(r, h, w, 6, 300, 3); y = fnoise(r, h, w, 60, 500, 2)
        g = 0.5 + 0.5 * np.sin(18 * y + 7 * x); g = 0.6 * g + 0.4 * x
        base = r.uniform([90, 50, 20], [220, 170, 120])
        im = base * (0.55 + 0.6 * g[..., None])
        for yy in np.arange(r.uniform(20, 100), h, r.uniform(90, 200)): im[int(yy):int(yy) + 3] *= 0.35
        im = np.clip(im, 0, 255).astype(np.uint8)
        return im if r.random() < 0.5 else cv2.resize(cv2.rotate(im, cv2.ROTATE_90_CLOCKWISE), (w, h))
    if kind == "cloth":
        yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
        p = r.uniform(3, 9)
        g = 0.25 * (np.sin(xx * 2 * np.pi / p) + np.sin(yy * 2 * np.pi / p)) + 1.4 * fnoise(r, h, w, 120, 90, 3) + 0.3 * r.random((h, w))
        return np.clip(r.uniform(20, 200, 3) * (0.4 + 0.6 * g[..., None]), 0, 255).astype(np.uint8)
    if kind == "pattern":  # printed cloth: repeated motifs
        n = int(r.integers(50, 130)); t = np.full((n, n, 3), a, np.uint8)
        for _ in range(int(r.integers(3, 8))):
            c = tuple(int(v) for v in r.uniform(0, 255, 3)); p = tuple(int(v) for v in r.integers(0, n, 2)); q = tuple(int(v) for v in r.integers(0, n, 2))
            m = r.integers(0, 3)
            if m == 0: cv2.circle(t, p, int(r.integers(4, n // 3)), c, int(r.choice([-1, 2, 3])))
            elif m == 1: cv2.line(t, p, q, c, int(r.integers(1, 6)))
            else: cv2.rectangle(t, p, q, c, int(r.choice([-1, 2])))
        im = np.tile(t, (h // n + 2, w // n + 2, 1))
        M = cv2.getRotationMatrix2D((w / 2, h / 2), r.uniform(0, 90), 1.0)
        return cv2.warpAffine(im, M, (w, h), borderMode=cv2.BORDER_REFLECT)
    return photo_bg(r, h, w)


_photos = None
def photo_bg(r, h=H, w=W):
    global _photos
    if _photos is None:
        _photos = sorted(glob.glob("C:/Windows/Web/**/*.jpg", recursive=True))
    im = Image.open(_photos[int(r.integers(len(_photos)))]); im.draft("RGB", (1400, 1400)); im = np.asarray(im.convert("RGB"))
    s = r.uniform(0.25, 1.0) * min(im.shape[0] / h, im.shape[1] / w)
    ch, cw = max(40, int(h * s)), max(30, int(w * s))
    y, x = int(r.integers(0, im.shape[0] - ch + 1)), int(r.integers(0, im.shape[1] - cw + 1))
    return cv2.resize(im[y:y + ch, x:x + cw], (w, h), interpolation=cv2.INTER_AREA if s > 1 else cv2.INTER_CUBIC)


# ---- geometry --------------------------------------------------------------
def project(r, tw, th, height, angle, tilt, cx, cy):
    """Homography texture -> frame: a plane card seen by a pinhole camera."""
    f = 620.0
    az = r.uniform(0, 2 * np.pi); t = np.radians(tilt)
    ax = np.array([np.cos(az), np.sin(az), 0.0]); K = np.array([[0, 0, ax[1]], [0, 0, -ax[0]], [-ax[1], ax[0], 0]])
    R = np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
    a = np.radians(angle); Rz = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    s = height / th; Z = f
    C = np.array([[s, 0, -s * tw / 2], [0, s, -s * th / 2], [0, 0, 0]])
    P = R @ Rz @ C; P[2] += np.array([0, 0, Z])
    M = np.array([[f, 0, cx], [0, f, cy], [0, 0, 1]]) @ P
    return M / M[2, 2]


def quad_of(M, rect):
    x0, y0, x1, y1 = rect
    p = np.array([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], np.float64)
    return cv2.perspectiveTransform(p, M)[0]


SS = 2
def paste(canvas, tex, M, r, shadow=True):
    th, tw = tex.shape[:2]
    S = np.diag([SS, SS, 1.0]) @ M
    size = (canvas.shape[1], canvas.shape[0])
    mask = np.zeros((th, tw), np.uint8); rad = int(0.045 * tw)
    cv2.rectangle(mask, (rad, 0), (tw - rad - 1, th - 1), 255, -1); cv2.rectangle(mask, (0, rad), (tw - 1, th - rad - 1), 255, -1)
    for c in ((rad, rad), (tw - rad - 1, rad), (rad, th - rad - 1), (tw - rad - 1, th - rad - 1)): cv2.circle(mask, c, rad, 255, -1)
    # prefilter when the card gets much smaller than its texture
    sc = np.sqrt(abs(np.linalg.det(S[:2, :2])))
    if sc < 0.7: tex = cv2.GaussianBlur(tex, (0, 0), 0.5 / sc)
    warp = cv2.warpPerspective(tex, S, size, flags=cv2.INTER_LINEAR)
    m = cv2.warpPerspective(mask, S, size, flags=cv2.INTER_LINEAR).astype(np.float32)[..., None] / 255
    if shadow:
        T = np.float32([[1, 0, r.uniform(-8, 8)], [0, 1, r.uniform(-8, 8)]])
        sh = cv2.GaussianBlur(cv2.warpAffine(m[..., 0], T, size), (0, 0), r.uniform(3, 9))[..., None]
        canvas = canvas * (1 - 0.45 * sh)
    return (canvas * (1 - m) + warp * m)


def frame(seed, deck, cond, i, cid, path, deckset):
    r = np.random.default_rng([seed, zlib.crc32(f"{deck}:{cond}".encode()), i])
    tex = card_tex(path); th, tw = tex.shape[:2]; rect = (0, 0, tw, th)
    hard = cond == "hard"
    if hard and deck == "starlog":  # the printed deck keeps its own art: only light changes
        if r.random() < 0.5: tex = recolor(tex, r) if r.random() < 0.3 else tex
    elif cond == "recolor" or hard: tex = recolor(tex, r)
    if cond == "stroke" or (hard and deck == "rws" and r.random() < 0.7): tex = stroke(tex, r)
    if cond == "border" or (hard and deck == "rws" and r.random() < 0.7): tex, rect = reborder(tex, r, deck, cid)
    th, tw = tex.shape[:2]
    kinds = {"texture": ["wood", "cloth", "pattern", "photo"], "multi": ["wood", "cloth", "plain"]}
    kind = str(r.choice(kinds.get(cond, ["plain", "wood", "cloth"])))
    if hard: kind = str(r.choice(["wood", "cloth", "pattern", "plain"]))
    bg = background(r, kind)
    canvas = cv2.resize(bg, (W * SS, H * SS), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    height = r.uniform(0.56, 0.84) * H
    angle = r.uniform(-12, 12) + (180 if r.random() < 0.5 else 0)
    tilt = r.uniform(0, 15)
    cx, cy = W / 2 + r.uniform(-35, 35), H / 2 + r.uniform(-35, 35)
    if cond == "tilt": tilt = r.uniform(30, 50)
    if cond == "rotate": angle = r.uniform(0, 360); height = r.uniform(0.5, 0.72) * H
    if cond == "sideways": angle = r.choice([90, 270]) + r.uniform(-12, 12); height = r.uniform(0.5, 0.7) * H
    if cond == "small": height = r.uniform(0.28, 0.42) * H; cx += r.uniform(-60, 60); cy += r.uniform(-80, 80)
    if hard: tilt = r.uniform(5, 32); angle += r.uniform(-20, 20); height = r.uniform(0.48, 0.75) * H
    others = []
    if cond == "multi":  # neighbours beside the target, one may cover a corner of it
        height = r.uniform(0.34, 0.46) * H
        for k, sx in enumerate((-1, 1)):
            j = int(r.integers(78))
            if j == i: j = (j + 1) % 78
            ocid, opath = deckset[j]; ot = card_tex(opath)
            M = project(r, ot.shape[1], ot.shape[0], height * r.uniform(0.95, 1.05), r.uniform(-15, 15) + (180 if r.random() < .5 else 0), 0,
                        cx + sx * height * r.uniform(0.54, 0.68), cy + r.uniform(-60, 60))
            others.append((ocid, ot, M))
    M = project(r, tw, th, height, angle, tilt, cx, cy)
    if others: canvas = paste(canvas, others[0][1], others[0][2], r)
    canvas = paste(canvas, tex, M, r)
    if others: canvas = paste(canvas, others[1][1], others[1][2], r)
    quad = quad_of(M, rect)
    big = quad * SS
    if cond == "glare" or (hard and r.random() < 0.5):
        g = np.zeros(canvas.shape[:2], np.float32)
        for _ in range(int(r.integers(1, 3))):
            u, v = r.uniform(0.2, 0.8, 2); c = big[0] * (1 - u) * (1 - v) + big[1] * u * (1 - v) + big[2] * u * v + big[3] * (1 - u) * v
            s = height * SS * (r.uniform(0.08, 0.2) if not hard else r.uniform(0.05, 0.11))
            cv2.ellipse(g, (int(c[0]), int(c[1])), (int(s), int(s * r.uniform(0.3, 1))), r.uniform(0, 180), 0, 360, float(r.uniform(150, 420)), -1)
        canvas = canvas + cv2.GaussianBlur(g, (0, 0), 22)[..., None]
    if cond == "finger" or (hard and r.random() < 0.35):
        skin = r.uniform([150, 95, 70], [245, 205, 180])
        for _ in range(int(r.integers(2, 4)) if not hard else 1):
            e = int(r.integers(4)); t = r.uniform(0.15, 0.85); p = big[e] * (1 - t) + big[(e + 1) % 4] * t
            inn = big.mean(0) - p; inn /= np.linalg.norm(inn)
            wd = height * SS * r.uniform(0.09, 0.13); L = height * SS * r.uniform(0.08, 0.22)
            a, b = p - inn * height * SS * 0.5, p + inn * L
            lay = np.zeros(canvas.shape[:2], np.uint8)
            cv2.line(lay, tuple(int(v) for v in a), tuple(int(v) for v in b), 255, int(wd), cv2.LINE_AA)
            d = cv2.distanceTransform(lay, cv2.DIST_L2, 3); shade = 0.6 + 0.4 * np.clip(d / (wd * 0.35), 0, 1)
            lm = lay.astype(np.float32)[..., None] / 255
            canvas = canvas * (1 - lm) + skin * shade[..., None] * lm
    im = cv2.resize(np.clip(canvas, 0, 400).astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    # light falloff over the table
    fall = 1 + r.uniform(-0.3, 0.3) * np.linspace(-1, 1, W)[None, :, None] + r.uniform(-0.3, 0.3) * np.linspace(-1, 1, H)[:, None, None]
    im = im * fall
    if cond == "blur" or hard:
        if r.random() < 0.5: im = cv2.GaussianBlur(im, (0, 0), r.uniform(1.6, 2.8) if not hard else r.uniform(0.7, 1.4))
        else:
            n = int(r.integers(7, 14)) if not hard else int(r.integers(3, 7)); k = np.zeros((n, n), np.float32); k[n // 2] = 1 / n
            k = cv2.warpAffine(k, cv2.getRotationMatrix2D((n / 2 - .5, n / 2 - .5), r.uniform(0, 180), 1), (n, n)); im = cv2.filter2D(im, -1, k / k.sum())
    else: im = cv2.GaussianBlur(im, (0, 0), 0.6)
    gain, noise = r.uniform(0.75, 1.1), r.uniform(1, 4)
    if cond == "dark": gain, noise = r.uniform(0.09, 0.22), r.uniform(3, 6)
    if hard: gain, noise = r.uniform(0.35, 1.1), r.uniform(2, 7)
    im = im * gain * r.uniform(0.85, 1.1, 3) + r.normal(0, noise, im.shape)
    im = np.clip(im, 0, 255).astype(np.uint8)
    q = int(r.integers(8, 18)) if cond == "jpeg" else int(r.integers(25, 60)) if hard else 88
    im = cv2.imdecode(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, q])[1], 1)
    gt = {"cardId": cid, "deck": deck, "quad": np.round(quad, 2).tolist(),
          "others": [{"cardId": o[0], "quad": np.round(quad_of(o[2], (0, 0, o[1].shape[1], o[1].shape[0])), 2).tolist()} for o in others]}
    return cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), gt


# ---- frames without any known card ----------------------------------------
def synth_card(r):
    """Card-shaped print that is not a tarot face: playing card, business card, abstract print, book page."""
    h, w = 700, int(700 * r.uniform(0.55, 0.72)); t = np.full((h, w, 3), r.uniform(200, 255), np.uint8)
    m = int(r.integers(4)); dark = tuple(int(v) for v in r.uniform(0, 110, 3))
    if m == 0:
        for y in np.linspace(0.18, 0.82, int(r.integers(2, 6))):
            for x in ((0.3, 0.7) if r.random() < 0.8 else (0.5,)):
                c = (int(x * w), int(y * h)); s = 45
                cv2.fillPoly(t, [np.array([[c[0], c[1] - s], [c[0] + s * 3 // 4, c[1]], [c[0], c[1] + s], [c[0] - s * 3 // 4, c[1]]])], dark)
    pil = Image.fromarray(t); d = ImageDraw.Draw(pil)
    if m in (1, 3):
        f = ImageFont.truetype(str(r.choice(FONTS)), int(r.integers(14, 40)) if m == 3 else 60); y = 50
        while y < h - 60:
            d.text((40, y), "".join(r.choice(list("abcdefghiklmnoprst  "), int(r.integers(6, 30)))), fill=dark, font=f); y += int(f.size * r.uniform(1.2, 1.8))
    t = np.asarray(pil).copy()
    if m == 2:
        for _ in range(int(r.integers(30, 120))):
            c = tuple(int(v) for v in r.uniform(0, 255, 3)); p = (int(r.integers(w)), int(r.integers(h))); q = (int(r.integers(w)), int(r.integers(h)))
            k = r.integers(3)
            if k == 0: cv2.circle(t, p, int(r.integers(5, 90)), c, int(r.choice([-1, 2, 3])))
            elif k == 1: cv2.line(t, p, q, (15, 15, 15), int(r.integers(1, 5)))
            else: cv2.ellipse(t, p, (int(r.integers(10, 120)), int(r.integers(5, 60))), r.uniform(0, 180), 0, r.uniform(90, 360), c, int(r.choice([-1, 2, 4])))
    cv2.rectangle(t, (18, 18), (w - 18, h - 18), dark, 3)
    return t


def neg_frame(seed, cond, i):
    r = np.random.default_rng([seed, zlib.crc32(cond.encode()), i])
    if cond == "photo": im = photo_bg(r).astype(np.float32)
    elif cond == "bg": im = background(r, ["wood", "cloth", "pattern", "plain"][i % 4]).astype(np.float32)
    else:
        if cond == "back":
            ps = [p for p in sorted(glob.glob(f"{REPO}/apps/web/public/cards/backs/*.webp")) if "-sm" not in p]
            tex = card_tex(ps[i % len(ps)]) if i % 3 else background(r, "pattern", 700, 410)
            if i % 3 == 0: cv2.rectangle(tex, (12, 12), (398, 688), (240, 240, 240), 16)
        elif cond == "mascot":
            ps = sorted(glob.glob(f"{REPO}/apps/web/public/characters/*-600.webp"))
            p = ps[i % len(ps)]; rg = Image.open(p).convert("RGBA"); b = Image.new("RGBA", rg.size, tuple(int(v) for v in r.uniform(60, 255, 3)) + (255,)); b.alpha_composite(rg)
            tex = np.asarray(b.convert("RGB")); tex = cv2.resize(tex, (int(tex.shape[1] * 700 / tex.shape[0]), 700), interpolation=cv2.INTER_AREA)
        elif cond == "photocard":  # a photo printed at card size
            tex = photo_bg(r, 700, 410)
        else: tex = synth_card(r)
        th, tw = tex.shape[:2]
        canvas = cv2.resize(background(r, str(r.choice(["wood", "cloth", "plain", "pattern"]))), (W * SS, H * SS)).astype(np.float32)
        M = project(r, tw, th, r.uniform(0.5, 0.85) * H, r.uniform(0, 360) if r.random() < .3 else r.uniform(-12, 12), r.uniform(0, 30), W / 2 + r.uniform(-30, 30), H / 2 + r.uniform(-30, 30))
        im = cv2.resize(paste(canvas, tex, M, r).astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    im = cv2.GaussianBlur(im, (0, 0), r.uniform(0.4, 1.4)) * r.uniform(0.5, 1.1) + r.normal(0, r.uniform(1, 5), im.shape)
    im = np.clip(im, 0, 255).astype(np.uint8)
    im = cv2.imdecode(cv2.imencode(".jpg", im, [cv2.IMWRITE_JPEG_QUALITY, int(r.integers(40, 90))])[1], 1)
    return cv2.cvtColor(im, cv2.COLOR_RGB2GRAY)


NEG = ["photo", "bg", "back", "mascot", "photocard", "synth"]
NEG_N = 300

if __name__ == "__main__":
    seed, out = int(sys.argv[1]), sys.argv[2]
    os.makedirs(out, exist_ok=True)
    want = sys.argv[3:] or [f"{d}:{c}" for d in ("rws", "starlog") for c in CONDS] + [f"neg:{c}" for c in NEG]
    for item in want:
        deck, cond = item.split(":"); gts = []
        with open(f"{out}/{deck}-{cond}.bin", "wb") as fh:
            if deck == "neg":
                for i in range(NEG_N): fh.write(neg_frame(seed, cond, i).tobytes()); gts.append(None)
            else:
                ds = deck_paths(deck)
                for i, (cid, p) in enumerate(ds):
                    g, gt = frame(seed, deck, cond, i, cid, p, ds); fh.write(g.tobytes()); gts.append(gt)
        json.dump({"w": W, "h": H, "gt": gts}, open(f"{out}/{deck}-{cond}.json", "w"))
        print(item, len(gts), flush=True)
