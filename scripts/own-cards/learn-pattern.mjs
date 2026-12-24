// Picks the 256 point pairs: same answer on true matches, different answers between places, not copies of each other.
import { writeFileSync } from "node:fs";
import * as E from "../../apps/web/lib/ownCards/engine.ts";
import { refs, loadSet, squareTo, apply, rng, TRAIN } from "./lib.mjs";
const pattern = new Int8Array(1024); // positions and directions only; answers are sampled below
const R = refs(), rand = rng(7), P = E.PATCH, C = 6000;
const cand = new Int8Array(C * 4);
for (let i = 0; i < C; i++) for (;;) {
  const g = () => { for (;;) { const v = (rand() + rand() + rand() - 1.5) * 1.25 * P; if (Math.abs(v) <= P) return Math.round(v); } };
  const a = [g(), g(), g(), g()]; const d = Math.hypot(a[0] - a[2], a[1] - a[3]);
  if (Math.hypot(a[0], a[1]) > P || Math.hypot(a[2], a[3]) > P || d < 4 || d > 20) continue;
  cand.set(a, i * 4); break;
}
const levels = (g0, n) => { const out = []; let g = g0; for (let l = 0; l < n; l++) { if (l) g = E.resize(g, Math.round(g0.w / E.STEP ** l), Math.round(g0.h / E.STEP ** l)); out.push({ w: g.w, h: g.h, s: E.featureImage(g) }); } return out; };
const sample = (L, x, y, t) => {
  const i = Math.round(y) * L.w + Math.round(x), c = Math.cos(t), n = Math.sin(t), out = new Uint8Array(C);
  for (let k = 0; k < C; k++) { const [a, b, d, e] = cand.subarray(k * 4, k * 4 + 4); out[k] = L.s[i + Math.round(a * n + b * c) * L.w + Math.round(a * c - b * n)] < L.s[i + Math.round(d * n + e * c) * L.w + Math.round(d * c - e * n)] ? 1 : 0; }
  return out;
};
const refF = R.map((r) => E.extract({ w: r.w, h: r.h, px: r.px }, E.REF_LEVELS, 300, pattern));
const A = [], B = []; const cacheL = new Map();
for (const s of process.argv.slice(2)) for (const { gt, w, h, gray } of loadSet(TRAIN, s)) {
  const ri = R.findIndex((r) => r.cardId === gt.cardId && r.deck === gt.deck), r = R[ri], f = refF[ri], k = 0.75;
  const g = E.resize({ w, h, px: Float32Array.from(gray) }, w * k, h * k), F = E.extract(g, 5, 600, pattern), LF = levels(g, 5);
  if (!cacheL.has(ri)) cacheL.set(ri, levels({ w: r.w, h: r.h, px: r.px }, E.REF_LEVELS)); const LR = cacheL.get(ri);
  const H = squareTo(gt.quad.map((p) => [p[0] * k, p[1] * k]), r.w, r.h); const pairs = [];
  for (let i = 0; i < f.n; i++) {
    const [x, y] = apply(H, f.x[i], f.y[i]), [xa, ya] = apply(H, f.x[i] + 4, f.y[i]), [xb, yb] = apply(H, f.x[i], f.y[i] + 4);
    if (f.y[i] / r.h > 0.87 || f.y[i] / r.h < 0.05) continue;
    const lf = Math.log(Math.sqrt(Math.abs((xa - x) * (yb - y) - (ya - y) * (xb - x))) / 4 * E.STEP ** f.level[i]) / Math.log(E.STEP);
    const [xt, yt] = apply(H, f.x[i] + 4 * Math.cos(f.theta[i]), f.y[i] + 4 * Math.sin(f.theta[i]));
    let b = 2.5, bj = -1; for (let j = 0; j < F.n; j++) if (Math.abs(F.level[j] - lf) < 0.8) { const d = Math.hypot(F.x[j] - x, F.y[j] - y) / E.STEP ** F.level[j]; if (d < b) { b = d; bj = j; } }
    if (bj < 0) continue; const e = F.theta[bj] - Math.atan2(yt - y, xt - x); if (Math.abs(Math.atan2(Math.sin(e), Math.cos(e))) > 0.45) continue; pairs.push([i, bj]);
  }
  for (let z = 0; z < 14 && pairs.length; z++) { const [i, j] = pairs.splice((rand() * pairs.length) | 0, 1)[0]; const a = LR[f.level[i]], b = LF[F.level[j]];
    const to = (L, x, full) => (x + 0.5) * L / full - 0.5;
    A.push(sample(a, to(a.w, f.x[i], r.w), to(a.h, f.y[i], r.h), f.theta[i])); B.push(sample(b, to(b.w, F.x[j], g.w), to(b.h, F.y[j], g.h), F.theta[j])); }
}
const n = A.length; console.log("pairs", n);
const score = new Float64Array(C), sgn = [];
for (let k = 0; k < C; k++) { let same = 0, one = 0; const v = new Int8Array(n); for (let i = 0; i < n; i++) { same += A[i][k] === B[i][k]; one += B[i][k]; v[i] = B[i][k] ? 1 : -1; } const p = one / n; score[k] = same / n - 2 * p * (1 - p) * 0 - (p * p + (1 - p) ** 2); sgn.push(v); }
const order = [...score.keys()].sort((a, b) => score[b] - score[a]); const pick = []; let lim = 0.25;
while (pick.length < 256) { for (const k of order) { if (pick.length >= 256) break; if (pick.includes(k)) continue; let ok = true; for (const q of pick) { let c = 0; const a = sgn[k], b = sgn[q]; for (let i = 0; i < n; i++) c += a[i] * b[i]; if (Math.abs(c / n) > lim) { ok = false; break; } } if (ok) pick.push(k); } console.log("limit", lim.toFixed(2), pick.length); lim += 0.05; }
const out = new Int8Array(1024); pick.forEach((k, i) => out.set(cand.subarray(k * 4, k * 4 + 4), i * 4)); writeFileSync("pattern.bin", out);
const dm = [], dr = []; for (let i = 0; i < n; i++) { let d = 0, q = 0; const o = (i + 1 + ((rand() * (n - 2)) | 0)) % n; for (const k of pick) { d += A[i][k] !== B[i][k]; q += A[i][k] !== B[o][k]; } dm.push(d); dr.push(q); }
const pc = (a, q) => a.sort((x, y) => x - y)[(a.length * q) | 0]; console.log("match dist p50/p80/p90", pc(dm, .5), pc(dm, .8), pc(dm, .9), "random p0.1/p1/p50", pc(dr, .001), pc(dr, .01), pc(dr, .5));
