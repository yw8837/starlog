// Builds cards.bin. Needs refs.* (prep.py), pattern.bin (learn-pattern.mjs) and the training frames (gen.py 100 train).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as E from "../../apps/web/lib/ownCards/engine.ts";
import { refs, loadSet, squareTo, apply, TRAIN } from "./lib.mjs";
/** The decks the camera knows: a deck nobody can hold yet is left out, though it still helps to tell the marks apart. */
const DECKS = ["rws"];
const PER_CARD = 150, OUT = process.argv[2] ?? "cards.bin";
const R = refs(), pattern = new Int8Array(readFileSync("pattern.bin"));
const feats = R.map((r) => E.extract({ w: r.w, h: r.h, px: r.px }, E.REF_LEVELS, 420, pattern));
const ham = (a, i, b, j) => { let d = 0; for (let k = 0; k < E.WORDS; k++) d += E.pop(a[i * E.WORDS + k] ^ b[j * E.WORDS + k]); return d; };
const hits = feats.map((f) => new Float32Array(f.n)), seen = R.map(() => 0);
const SETS = ["rws-hard", "starlog-hard", "rws-recolor", "rws-border", "rws-stroke", "rws-tilt", "starlog-tilt", "rws-blur", "starlog-blur"].filter((s) => existsSync(`${TRAIN}/${s}.json`));
for (const s of SETS) for (const { gt, w, h, gray } of loadSet(TRAIN, s)) {
  const ri = R.findIndex((r) => r.cardId === gt.cardId && r.deck === gt.deck), r = R[ri], f = feats[ri];
  const F = E.extract(E.resize({ w, h, px: Float32Array.from(gray) }, w * 0.75, h * 0.75), 5, 500, pattern), H = squareTo(gt.quad.map((p) => [p[0] * 0.75, p[1] * 0.75]), r.w, r.h); seen[ri]++;
  for (let i = 0; i < f.n; i++) { const [x, y] = apply(H, f.x[i], f.y[i]); let b = 81; for (let j = 0; j < F.n; j++) if (Math.hypot(F.x[j] - x, F.y[j] - y) < 4 * E.STEP ** F.level[j] && Math.abs(F.x[j] - x) < 12) b = Math.min(b, ham(f.bits, i, F.bits, j)); if (b < 81) hits[ri][i] += b < 60 ? 1 : 0.7; }
}
// How many other cards of the same deck carry the same mark at the same place (frames, hats, suit symbols).
const common = feats.map((f, a) => { const out = new Float32Array(f.n); for (let i = 0; i < f.n; i++) { let c = 0; for (let b = 0; b < R.length; b++) { if (b === a || R[b].deck !== R[a].deck) continue; const g = feats[b]; for (let j = 0; j < g.n; j++) if (Math.abs(g.x[j] - f.x[i]) < 12 && Math.abs(g.y[j] - f.y[i]) < 12 && ham(f.bits, i, g.bits, j) < 70) { c++; break; } } out[i] = c; } return out; });
const ids = [], bits = [], xy = [], th = [], lv = [], tm = [];
R.forEach((r, c) => { if (!DECKS.includes(r.deck)) return;
  const f = feats[c];
  const rank = [...Array(f.n).keys()].filter((i) => f.y[i] / r.h > 0.045 && f.y[i] / r.h < 0.875 && f.x[i] / r.w > 0.05 && f.x[i] / r.w < 0.95)
    .map((i) => [i, hits[c][i] / seen[c] - 0.06 * common[c][i] + 0.0003 * (f.n - i)]).sort((a, b) => b[1] - a[1]);
  const pick = [], cell = new Map(); // spread over the card so a covered part never hides everything
  for (const cap of [5, 9, 99]) for (const [i] of rank) { if (pick.length >= PER_CARD) break; if (pick.includes(i)) continue; const k = ((f.x[i] / r.w * 5) | 0) + 5 * ((f.y[i] / r.h * 8) | 0); if ((cell.get(k) ?? 0) >= cap) continue; cell.set(k, (cell.get(k) ?? 0) + 1); pick.push(i); }
  const width = r.aspect * E.UNIT;
  ids.push([r.cardId, r.deck, Math.round(width * 10) / 10, pick.length]);
  for (const i of pick) { bits.push(...f.bits.subarray(i * E.WORDS, (i + 1) * E.WORDS)); xy.push(Math.round((f.x[i] + 0.5) / r.w * width * 16), Math.round((f.y[i] + 0.5) / r.h * E.UNIT * 16)); th.push(Math.round((f.theta[i] / 2 / Math.PI + 1) * 256) & 255); lv.push(f.level[i]); }
  const t = E.templateImage(E.resize({ w: r.w, h: r.h, px: r.px }, E.TW, E.TH).px);
  const q = (v) => Math.max(0, Math.min(15, Math.round(v / 0.4 + 7.5)));
  const p = new Uint8Array(t.length / 2); for (let i = 0; i < p.length; i++) p[i] = q(t[2 * i]) | (q(t[2 * i + 1]) << 4); tm.push(p);
});
let meta = JSON.stringify(ids); while (meta.length % 4) meta += " ";
const buf = Buffer.concat([Buffer.from(Uint32Array.of(E.MAGIC, ids.length, th.length, meta.length).buffer), Buffer.from(meta), Buffer.from(pattern.buffer, pattern.byteOffset, 1024), Buffer.from(Uint32Array.from(bits).buffer), Buffer.from(Uint16Array.from(xy).buffer), Buffer.from(th), Buffer.from(lv), ...tm.map((p) => Buffer.from(p))]);
writeFileSync(OUT, buf); console.log(OUT, buf.length, "bytes", th.length, "features", SETS.length, "training sets");
