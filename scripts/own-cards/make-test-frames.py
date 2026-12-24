"""Small gray frames for engine.test.ts: test-frames.bin.gz (360x480, 32 gray steps) and test-frames.json."""
import gzip, json
import cv2
import numpy as np
D = "dev"
PICK = [("rws-basic", 0), ("rws-basic", 1), ("rws-basic", 2), ("rws-basic", 3), ("starlog-basic", 14), ("starlog-basic", 17), ("rws-sideways", 30), ("starlog-sideways", 31), ("rws-border", 40),
        ("rws-multi", 5), ("neg-back", 1), ("neg-back", 4), ("neg-synth", 2), ("neg-bg", 2)]
raw, meta = [], []
for s, i in PICK:
    j = json.load(open(f"{D}/{s}.json")); f = np.fromfile(f"{D}/{s}.bin", np.uint8, 480 * 640, offset=i * 480 * 640).reshape(640, 480)
    f = cv2.resize(f, (360, 480), interpolation=cv2.INTER_AREA) // 8 * 8; raw.append(f.tobytes()); g = j["gt"][i]
    q = g and [[round((x + 0.5) * 0.75 - 0.5, 1), round((y + 0.5) * 0.75 - 0.5, 1)] for x, y in g["quad"]]
    meta.append({"from": f"{s}#{i}", "cards": [c["cardId"] for c in [g, *g["others"]]] if g else [], "deck": g and g["deck"], "quad": q})
open("test-frames.bin.gz", "wb").write(gzip.compress(b"".join(raw), 9, mtime=0)); json.dump({"w": 360, "h": 480, "frames": meta}, open("test-frames.json", "w"), indent=1)
