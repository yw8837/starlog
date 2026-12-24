"""Fake camera clip for e2e: Chrome --use-fake-device-for-media-stream --use-file-for-fake-video-capture=<this file>.

usage: python make-fake-camera.py [out.y4m]
640x480, 10 fps, 84 frames (8.4 s, about 39 MB); Chrome loops it. Three cards in turn on a wooden table,
the second one reversed, empty table in between. <out>.json lists what each frame shows.
"""
import json
import sys
import cv2
import numpy as np
import gen

OUT = sys.argv[1] if len(sys.argv) > 1 else "fake-camera.y4m"
W, H, FPS, HOLD, GAP = 640, 480, 10, 24, 4
SHOW = [("rws", "major-17-star", 0), ("rws", "major-19-sun", 180), ("rws", "cups-06", 0)]

r = np.random.default_rng(20261224)
table = cv2.resize(gen.background(r, "wood", 520, 700), (700 * gen.SS, 520 * gen.SS), interpolation=cv2.INTER_CUBIC).astype(np.float32)
truth = []
with open(OUT, "wb") as fh:
    fh.write(f"YUV4MPEG2 W{W} H{H} F{FPS}:1 Ip A1:1 C420jpeg\n".encode())

    def put(card, k, t):
        # slow hand movement; the card slides in and out during the first and last frames of its turn
        sx, sy = 12 * np.sin(t * 0.21), 9 * np.sin(t * 0.17 + 1)
        x0, y0 = int((30 + sx) * gen.SS), int((20 + sy) * gen.SS)
        canvas = table[y0:y0 + H * gen.SS, x0:x0 + W * gen.SS].copy()
        quad = None
        if card:
            deck, cid, turn = card
            tex = gen.card_tex(dict(gen.deck_paths(deck))[cid]); th, tw = tex.shape[:2]
            slide = 420 * (max(0, 3 - k) / 3) ** 2 - 420 * (max(0, k - (HOLD - 4)) / 3) ** 2
            q = np.random.default_rng(5)  # same lean direction for the whole turn
            M = gen.project(q, tw, th, 385, turn + 4 + 2 * np.sin(t * 0.15), 9 + 4 * np.sin(t * 0.1), W / 2 + slide - sx, H / 2 - sy)
            canvas = gen.paste(canvas, tex, M, np.random.default_rng(6))
            quad = gen.quad_of(M, (0, 0, tw, th))
        im = cv2.resize(canvas.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
        im = np.clip(cv2.GaussianBlur(im, (0, 0), 0.7) * 0.95 + r.normal(0, 2.5, im.shape), 0, 255).astype(np.uint8)
        fh.write(b"FRAME\n" + cv2.cvtColor(im, cv2.COLOR_RGB2YUV_I420).tobytes())
        whole = quad is not None and quad.min() > 0 and quad[:, 0].max() < W and quad[:, 1].max() < H
        truth.append({"cardId": card[1] if whole else None, "deck": card[0] if whole else None, "reversed": bool(card and card[2]), "quad": np.round(quad, 1).tolist() if whole else None, "partly": bool(quad is not None and not whole)})

    t = 0
    for card in SHOW:
        for k in range(GAP): put(None, k, t); t += 1
        for k in range(HOLD): put(card, k, t); t += 1
json.dump({"w": W, "h": H, "fps": FPS, "frames": truth}, open(OUT.rsplit(".", 1)[0] + ".json", "w"))
print(OUT, t, "frames")
