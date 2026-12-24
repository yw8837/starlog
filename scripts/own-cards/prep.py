"""Decodes the 156 reference drawings to small gray images for build-index.mjs (refs.bin, refs.json)."""
import json
import cv2
import numpy as np
from gen import deck_paths, card_tex
REF_H = 330
out, meta = [], []
for deck in ("rws", "starlog"):
    for cid, p in deck_paths(deck):
        g = cv2.cvtColor(card_tex(p), cv2.COLOR_RGB2GRAY)
        w = round(g.shape[1] * REF_H / g.shape[0])
        out.append(cv2.resize(g, (w, REF_H), interpolation=cv2.INTER_AREA).tobytes())
        meta.append({"cardId": cid, "deck": deck, "w": w, "h": REF_H, "aspect": g.shape[1] / g.shape[0]})
open("refs.bin", "wb").write(b"".join(out)); json.dump(meta, open("refs.json", "w"))
