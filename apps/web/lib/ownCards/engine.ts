/**
 * Recognises a printed tarot card in one gray camera frame and returns its four corners.
 *
 * Pure TypeScript: no DOM, no dependencies, safe in a Web Worker.
 *  1. "Line image": difference of blurs divided by local contrast, so ink lines count and colour does not.
 *  2. Oriented binary features (blob points on a five-step pyramid), matched to every reference card.
 *  3. Matches vote for one placement of one card (each match alone fixes shift, turn and size).
 *  4. The best few cards are laid flat on a small grid, aligned to the reference drawing and compared.
 * It returns null unless the drawing itself agrees, and agrees better than any other card does.
 */

export type Point = [number, number];

export interface Recognition {
  cardId: string;
  /** Which reference drawing matched: "rws" (Rider-Waite family) or "starlog". */
  deck: string;
  orientation: "upright" | "reversed";
  /** Clockwise turn of the card's top from the top of the frame, 0–360. Near 90 or 270 the card lies sideways. */
  angle: number;
  /** Card corners in input pixels: the card's own top-left first, then clockwise. */
  quad: Point[];
  /** How well the drawing agrees, 0–1. */
  score: number;
  /** Lead over the best different card, 0–1. */
  margin: number;
}

export interface FrameQuality {
  ok: boolean;
  reason: "dark" | "blurry" | "flat" | null;
  /** Mean gray level, 0–255. */
  brightness: number;
  /** Fine detail against coarse detail, about 0–1; low when out of focus or moving. */
  sharpness: number;
}

export interface Index {
  ids: string[];
  decks: string[];
  /** Width of each card when its height is UNIT. */
  widths: Float32Array;
  /** First feature of each card; one extra entry closes the last card. */
  starts: Uint32Array;
  x: Float32Array;
  y: Float32Array;
  /** Pyramid step the feature was found on. */
  level: Uint8Array;
  /** Radians. */
  theta: Float32Array;
  bits: Uint32Array;
  /** 256 point pairs inside a patch, x1 y1 x2 y2, chosen by learn-pattern.mjs. */
  pattern: Int8Array;
  /** TW x TH line image per card. */
  templates: Float32Array[];
}

/** Feature points of one image. */
export interface Features {
  n: number;
  x: Float32Array;
  y: Float32Array;
  level: Uint8Array;
  theta: Float32Array;
  bits: Uint32Array;
}

export const UNIT = 1000;
export const TW = 72;
export const TH = 124;
export const STEP = 1.26;
export const WORDS = 8;
/** Long side of the first pyramid level; bigger frames are shrunk to it. */
const WORK = 480;
const LEVELS = 5;
const FRAME_FEATURES = 500;
/** Card height in pixels on reference level 0. */
export const REF_H = 330;
export const REF_LEVELS = 4;
export const PATCH = 15;
const BORDER = PATCH + 3;
/** The part of the card that is compared: not the border, not the title band. */
const ART = { x0: 0.07, x1: 0.93, y0: 0.05, y1: 0.87 };

// ---------------------------------------------------------------- images

interface Gray {
  w: number;
  h: number;
  px: Float32Array;
}

/** Bilinear resize; big reductions first average whole blocks so nothing aliases. */
export function resize(src: Gray, w: number, h: number): Gray {
  let s = src;
  const f = Math.floor(Math.min(src.w / w, src.h / h));
  if (f >= 2) {
    const bw = Math.floor(src.w / f);
    const bh = Math.floor(src.h / f);
    const px = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let sum = 0;
        for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) sum += src.px[(y * f + j) * src.w + x * f + i]!;
        px[y * bw + x] = sum / (f * f);
      }
    }
    s = { w: bw, h: bh, px };
  }
  const out = new Float32Array(w * h);
  const xi = new Int32Array(w);
  const xf = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const u = Math.min(Math.max(((x + 0.5) * s.w) / w - 0.5, 0), s.w - 1.001);
    xi[x] = u | 0;
    xf[x] = u - (u | 0);
  }
  for (let y = 0; y < h; y++) {
    const v = Math.min(Math.max(((y + 0.5) * s.h) / h - 0.5, 0), s.h - 1.001);
    const a = (v | 0) * s.w;
    const b = a + s.w;
    const fy = v - (v | 0);
    for (let x = 0; x < w; x++) {
      const i = xi[x]!;
      const fx = xf[x]!;
      const top = s.px[a + i]! + (s.px[a + i + 1]! - s.px[a + i]!) * fx;
      const low = s.px[b + i]! + (s.px[b + i + 1]! - s.px[b + i]!) * fx;
      out[y * w + x] = top + (low - top) * fy;
    }
  }
  return { w, h, px: out };
}

/** Box blur, edges clamped. `tmp` and `out` may not alias `src`. */
function box(src: Float32Array, out: Float32Array, tmp: Float32Array, w: number, h: number, r: number): void {
  const k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let sum = src[o]! * (r + 1);
    for (let i = 1; i <= r; i++) sum += src[o + Math.min(i, w - 1)]!;
    for (let x = 0; x < w; x++) {
      tmp[o + x] = sum * k;
      sum += src[o + (x + r + 1 < w ? x + r + 1 : w - 1)]! - src[o + (x > r ? x - r : 0)]!;
    }
  }
  const sums = new Float32Array(w);
  for (let x = 0; x < w; x++) sums[x] = tmp[x]! * (r + 1);
  for (let i = 1; i <= r; i++) {
    const o = Math.min(i, h - 1) * w;
    for (let x = 0; x < w; x++) sums[x]! += tmp[o + x]!;
  }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    const add = (y + r + 1 < h ? y + r + 1 : h - 1) * w;
    const sub = (y > r ? y - r : 0) * w;
    for (let x = 0; x < w; x++) {
      const v = sums[x]!;
      out[o + x] = v * k;
      sums[x] = v + tmp[add + x]! - tmp[sub + x]!;
    }
  }
}

/** Difference of blurs over local contrast, clipped to ±3: ink lines negative, paper gaps positive. */
export function lineImage(g: Gray, fine: number, wide: number, local: number, floor: number): Float32Array {
  const { w, h, px } = g;
  const n = w * h;
  const tmp = new Float32Array(n);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  const d = new Float32Array(n);
  if (fine > 0) box(px, a, tmp, w, h, fine);
  else a.set(px);
  box(px, d, tmp, w, h, wide);
  box(d, b, tmp, w, h, wide);
  for (let i = 0; i < n; i++) {
    const v = a[i]! - b[i]!;
    d[i] = v;
    a[i] = v * v;
  }
  box(a, b, tmp, w, h, local);
  box(b, a, tmp, w, h, local);
  for (let i = 0; i < n; i++) {
    const v = d[i]! / Math.sqrt(a[i]! + floor);
    d[i] = v > 3 ? 3 : v < -3 ? -3 : v;
  }
  return d;
}

// ---------------------------------------------------------------- features

const DISC: number[] = [];
for (let y = -PATCH + 2; y <= PATCH - 2; y++) {
  // every other pixel, checkerboard, is enough for a direction
  for (let x = -PATCH + 2 + (y & 1); x <= PATCH - 2; x += 2) if (x * x + y * y <= (PATCH - 2) ** 2) DISC.push(x, y);
}

const WEIGHT = Float32Array.from({ length: DISC.length / 2 }, (_, k) => Math.exp(-(DISC[2 * k]! ** 2 + DISC[2 * k + 1]! ** 2) / (2 * 6.5 ** 2)));

/** Blob points of one level: strongest per cell, then the strongest overall. */
export function detect(s: Float32Array, w: number, h: number, want: number, cell: number, min: number): Int32Array {
  const gw = Math.ceil(w / cell);
  const gh = Math.ceil(h / cell);
  const bestV = new Float32Array(gw * gh);
  const bestI = new Int32Array(gw * gh).fill(-1);
  for (let y = BORDER; y < h - BORDER; y++) {
    const row = ((y / cell) | 0) * gw;
    for (let x = BORDER; x < w - BORDER; x++) {
      const i = y * w + x;
      const c = 2 * s[i]!;
      const xx = s[i - 2]! + s[i + 2]! - c;
      const yy = s[i - 2 * w]! + s[i + 2 * w]! - c;
      if (xx * yy <= min) continue;
      const xy = (s[i - 2 * w - 2]! + s[i + 2 * w + 2]! - s[i - 2 * w + 2]! - s[i + 2 * w - 2]!) * 0.25;
      const v = xx * yy - xy * xy;
      const g = row + ((x / cell) | 0);
      if (v > min && v > bestV[g]!) {
        bestV[g] = v;
        bestI[g] = i;
      }
    }
  }
  const order: number[] = [];
  for (let g = 0; g < bestI.length; g++) {
    if (bestI[g]! < 0) continue;
    // drop a cell's point when a stronger neighbour cell holds the same blob
    const gx = g % gw;
    const px = bestI[g]! % w;
    const py = (bestI[g]! / w) | 0;
    let keep = true;
    for (let j = -1; j <= 1 && keep; j++) {
      for (let i = -1; i <= 1; i++) {
        const o = g + j * gw + i;
        if ((!i && !j) || gx + i < 0 || gx + i >= gw || o < 0 || o >= bestI.length || bestV[o]! <= bestV[g]!) continue;
        if (Math.abs((bestI[o]! % w) - px) <= 3 && Math.abs(((bestI[o]! / w) | 0) - py) <= 3) keep = false;
      }
    }
    if (keep) order.push(g);
  }
  order.sort((p, q) => bestV[q]! - bestV[p]!);
  return Int32Array.from(order.slice(0, want), (g) => bestI[g]!);
}

const TURN = 2 * Math.PI;
const BINS = 32;

/** Main edge direction of the patch: peak of a smoothed histogram of gradient directions. */
export function orient(s: Float32Array, w: number, i: number): number {
  const hist = new Float32Array(BINS);
  for (let k = 0; k < DISC.length; k += 2) {
    const p = i + DISC[k + 1]! * w + DISC[k]!;
    const gx = s[p + 1]! - s[p - 1]!;
    const gy = s[p + w]! - s[p - w]!;
    const m = Math.sqrt(gx * gx + gy * gy) * WEIGHT[k >> 1]!;
    const at = (atan2(gy, gx) / TURN + 1) * BINS;
    const f = at - (at | 0);
    hist[(at | 0) % BINS]! += m * (1 - f);
    hist[((at | 0) + 1) % BINS]! += m * f;
  }
  let best = -1;
  let peak = 0;
  const at = (b: number) => hist[(b + BINS) % BINS]!;
  const smooth = (b: number) => 6 * at(b) + 4 * (at(b - 1) + at(b + 1)) + at(b - 2) + at(b + 2);
  for (let b = 0; b < BINS; b++) {
    const v = smooth(b);
    if (v > best) {
      best = v;
      peak = b;
    }
  }
  const l = smooth(peak - 1);
  const r = smooth(peak + 1);
  const shift = (0.5 * (l - r)) / (l - 2 * best + r - 1e-9);
  return ((peak + shift) / BINS) * TURN;
}

/** Fast atan2, within 0.3 degrees. */
function atan2(y: number, x: number): number {
  const ax = x < 0 ? -x : x;
  const ay = y < 0 ? -y : y;
  const a = (ax < ay ? ax : ay) / ((ax < ay ? ay : ax) + 1e-12);
  let r = a * (0.7853982 + 0.273 * (1 - a));
  if (ay > ax) r = 1.5707964 - r;
  if (x < 0) r = Math.PI - r;
  return y < 0 ? -r : r;
}

/** 256 yes/no answers: is this point darker than that one, in the patch turned by `theta`. */
export function describe(s: Float32Array, w: number, i: number, theta: number, pattern: Int8Array, out: Uint32Array, o: number): void {
  const c = Math.cos(theta);
  const n = Math.sin(theta);
  let p = 0;
  for (let k = 0; k < WORDS; k++) {
    let word = 0;
    for (let b = 0; b < 32; b++, p += 4) {
      const x1 = pattern[p]!;
      const y1 = pattern[p + 1]!;
      const x2 = pattern[p + 2]!;
      const y2 = pattern[p + 3]!;
      const a = s[i + Math.round(x1 * n + y1 * c) * w + Math.round(x1 * c - y1 * n)]!;
      const d = s[i + Math.round(x2 * n + y2 * c) * w + Math.round(x2 * c - y2 * n)]!;
      if (a < d) word |= 1 << b;
    }
    out[o + k] = word >>> 0;
  }
}

/** The smoothed line image features are read from. */
export function featureImage(g: Gray): Float32Array {
  const d = lineImage(g, 1, 3, 12, 6);
  const tmp = new Float32Array(d.length);
  const s = new Float32Array(d.length);
  box(d, s, tmp, g.w, g.h, 1);
  return s;
}

/** Features of a whole pyramid. Coordinates are in pixels of level 0. */
export function extract(g0: Gray, levels: number, budget: number, pattern: Int8Array): Features {
  const xs: number[] = [];
  const ys: number[] = [];
  const lv: number[] = [];
  const th: number[] = [];
  const parts: Uint32Array[] = [];
  let g = g0;
  let left = 0;
  for (let l = 0; l < levels; l++) left += STEP ** -l;
  for (let l = 0; l < levels; l++) {
    const k = STEP ** l;
    if (l) g = resize(g, Math.round(g0.w / k), Math.round(g0.h / k));
    if (g.w < 3 * BORDER || g.h < 3 * BORDER) break;
    const s = featureImage(g);
    const pts = detect(s, g.w, g.h, Math.round((budget * STEP ** -l) / left), 8, 0.05);
    const bits = new Uint32Array(pts.length * WORDS);
    const kx = g0.w / g.w;
    const ky = g0.h / g.h;
    for (let j = 0; j < pts.length; j++) {
      const i = pts[j]!;
      const t = orient(s, g.w, i);
      describe(s, g.w, i, t, pattern, bits, j * WORDS);
      xs.push(((i % g.w) + 0.5) * kx - 0.5);
      ys.push((((i / g.w) | 0) + 0.5) * ky - 0.5);
      lv.push(l);
      th.push(t);
    }
    parts.push(bits);
  }
  const bits = new Uint32Array(xs.length * WORDS);
  let o = 0;
  for (const p of parts) {
    bits.set(p, o);
    o += p.length;
  }
  return { n: xs.length, x: Float32Array.from(xs), y: Float32Array.from(ys), level: Uint8Array.from(lv), theta: Float32Array.from(th), bits };
}

/** Bits set in a word. */
export function pop(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

// ---------------------------------------------------------------- index file

/** Reads cards.bin (layout in build-index.mjs). Throws when the file is not one. */
export function loadIndex(buf: ArrayBuffer): Index {
  const head = new DataView(buf);
  if (buf.byteLength < 16 || head.getUint32(0, true) !== MAGIC) throw new Error("not a card index");
  const cards = head.getUint32(4, true);
  const total = head.getUint32(8, true);
  const metaLen = head.getUint32(12, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 16, metaLen))) as [string, string, number, number][];
  let o = 16 + metaLen;
  const pattern = new Int8Array(buf.slice(o, o + WORDS * 128));
  o += WORDS * 128;
  const bits = new Uint32Array(buf.slice(o, o + total * WORDS * 4));
  o += total * WORDS * 4;
  const xy = new Uint16Array(buf.slice(o, o + total * 4));
  o += total * 4;
  const theta = Float32Array.from(new Uint8Array(buf, o, total), (v) => (v / 256) * TURN);
  o += total;
  const level = new Uint8Array(buf.slice(o, o + total));
  o += total;
  const templates: Float32Array[] = [];
  for (let c = 0; c < cards; c++) {
    const packed = new Uint8Array(buf, o, (TW * TH) / 2);
    const t = new Float32Array(TW * TH);
    for (let i = 0; i < packed.length; i++) {
      t[2 * i] = ((packed[i]! & 15) - 7.5) * 0.4;
      t[2 * i + 1] = ((packed[i]! >> 4) - 7.5) * 0.4;
    }
    templates.push(t);
    o += packed.length;
  }
  const starts = new Uint32Array(cards + 1);
  meta.forEach((m, c) => (starts[c + 1] = starts[c]! + m[3]));
  return {
    ids: meta.map((m) => m[0]),
    decks: meta.map((m) => m[1]),
    widths: Float32Array.from(meta, (m) => m[2]),
    starts,
    x: Float32Array.from({ length: total }, (_, i) => xy[2 * i]! / 16),
    y: Float32Array.from({ length: total }, (_, i) => xy[2 * i + 1]! / 16),
    level,
    theta,
    bits,
    pattern,
    templates,
  };
}
export const MAGIC = 0x31434c53; // "SLC1"

// ---------------------------------------------------------------- matching

/** Two feature descriptions this many bits apart (of 256) can still be the same spot. */
const MAX_BITS = 80;
/** Features per card in the first round, and cards that get the second round. */
const FIRST_LOOK = 60;
const SHORTLIST = 30;
/** Cards whose drawing is laid flat and compared. */
const TRIED = 6;

/** Matched reference feature, frame feature and weight, for one card. */
interface Matches {
  ref: number[];
  query: number[];
  weight: number[];
}

/** Bits set in two words together. */
function pop2(a: number, b: number): number {
  a -= (a >>> 1) & 0x55555555;
  b -= (b >>> 1) & 0x55555555;
  a = (a & 0x33333333) + ((a >>> 2) & 0x33333333) + (b & 0x33333333) + ((b >>> 2) & 0x33333333);
  return Math.imul((a & 0x0f0f0f0f) + ((a >>> 4) & 0x0f0f0f0f), 0x01010101) >>> 24;
}

/** Nearest frame feature of reference features `lo` to `hi` (counted inside the card), appended to `out`. */
function match(f: Features, ix: Index, card: number, lo: number, hi: number, out: Matches): void {
  const q = f.bits;
  const r = ix.bits;
  const end = f.n * WORDS;
  const last = Math.min(ix.starts[card]! + hi, ix.starts[card + 1]!);
  for (let i = ix.starts[card]! + lo; i < last; i++) {
    const o = i * WORDS;
    const a0 = r[o]! | 0, a1 = r[o + 1]! | 0, a2 = r[o + 2]! | 0, a3 = r[o + 3]! | 0;
    let best = MAX_BITS + 1;
    let at = -1;
    for (let j = 0; j < end; j += WORDS) {
      // two words tell most strangers apart
      let d = pop2(a0 ^ q[j]!, a1 ^ q[j + 1]!);
      if (d > 26) continue;
      d += pop2(a2 ^ q[j + 2]!, a3 ^ q[j + 3]!);
      if (d >= best) continue;
      d += pop2(r[o + 4]! ^ q[j + 4]!, r[o + 5]! ^ q[j + 5]!) + pop2(r[o + 6]! ^ q[j + 6]!, r[o + 7]! ^ q[j + 7]!);
      if (d < best) {
        best = d;
        at = j;
      }
    }
    if (at < 0) continue;
    out.ref.push(i);
    out.query.push(at / WORDS);
    out.weight.push(best < 40 ? 1 : (MAX_BITS + 10 - best) / 50);
  }
}

/** Row-major 3x3, last entry 1. Maps card coordinates (centre 0, edges ±0.5) to level-0 pixels. */
type Homography = Float64Array;

interface Placement {
  card: number;
  votes: number;
  h: Homography;
  matches: Matches;
}

/** Best placement of one card: the match whose own shift, turn and size the most others agree with. */
function vote(c: number, m: Matches, f: Features, ix: Index): Placement | null {
  const n = m.ref.length;
  if (n < 3) return null;
  const rx = new Float32Array(n), ry = new Float32Array(n), qx = new Float32Array(n), qy = new Float32Array(n);
  const turn = new Float32Array(n), size = new Float32Array(n);
  const width = ix.widths[c]!;
  for (let k = 0; k < n; k++) {
    const i = m.ref[k]!;
    const j = m.query[k]!;
    rx[k] = ix.x[i]! - width / 2;
    ry[k] = ix.y[i]! - UNIT / 2;
    qx[k] = f.x[j]!;
    qy[k] = f.y[j]!;
    turn[k] = f.theta[j]! - ix.theta[i]!;
    size[k] = f.level[j]! - ix.level[i]!;
  }
  let best = 0;
  let pick = -1;
  for (let k = 0; k < n; k++) {
    const s = (STEP ** size[k]! * REF_H) / UNIT;
    const cs = Math.cos(turn[k]!) * s;
    const sn = Math.sin(turn[k]!) * s;
    const near = (0.09 * s * UNIT) ** 2;
    let sum = 0;
    for (let l = 0; l < n; l++) {
      const dx = rx[l]! - rx[k]!;
      const dy = ry[l]! - ry[k]!;
      const ex = qx[k]! + cs * dx - sn * dy - qx[l]!;
      const ey = qy[k]! + sn * dx + cs * dy - qy[l]!;
      if (ex * ex + ey * ey > near || Math.abs(size[l]! - size[k]!) > 1.5 || Math.cos(turn[l]! - turn[k]!) < 0.8) continue;
      sum += m.weight[l]!;
    }
    if (sum > best) {
      best = sum;
      pick = k;
    }
  }
  if (pick < 0) return null;
  const s = (STEP ** size[pick]! * REF_H) / UNIT;
  const cs = Math.cos(turn[pick]!) * s;
  const sn = Math.sin(turn[pick]!) * s;
  const h = Float64Array.of(
    cs * width, -sn * UNIT, qx[pick]! - cs * rx[pick]! + sn * ry[pick]!,
    sn * width, cs * UNIT, qy[pick]! - sn * rx[pick]! - cs * ry[pick]!,
    0, 0, 1,
  );
  return { card: c, votes: best, h, matches: m };
}

/** Solves A x = b in place (Gaussian elimination with pivoting). */
function solve(A: Float64Array, b: Float64Array, n: number): void {
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(A[r * n + i]!) > Math.abs(A[p * n + i]!)) p = r;
    if (p !== i) {
      for (let c = 0; c < n; c++) {
        const t = A[i * n + c]!;
        A[i * n + c] = A[p * n + c]!;
        A[p * n + c] = t;
      }
      const t = b[i]!;
      b[i] = b[p]!;
      b[p] = t;
    }
    const d = A[i * n + i]! || 1e-12;
    for (let r = i + 1; r < n; r++) {
      const k = A[r * n + i]! / d;
      if (!k) continue;
      for (let c = i; c < n; c++) A[r * n + c]! -= k * A[i * n + c]!;
      b[r]! -= k * b[i]!;
    }
  }
  for (let i = n - 1; i >= 0; i--) {
    let v = b[i]!;
    for (let c = i + 1; c < n; c++) v -= A[i * n + c]! * b[c]!;
    b[i] = v / (A[i * n + i]! || 1e-12);
  }
}

/** Fits the full perspective placement to the agreeing matches, tightening the tolerance each round. */
function fit(p: Placement, f: Features, ix: Index): number {
  const m = p.matches;
  const h = p.h;
  const width = ix.widths[p.card]!;
  let used = 0;
  for (const tol of [0.1, 0.07, 0.045, 0.03, 0.022, 0.022]) {
    const tall = Math.hypot(h[1]!, h[4]!);
    const A = new Float64Array(64);
    const b = new Float64Array(8);
    const J = new Float64Array(8);
    used = 0;
    for (let k = 0; k < m.ref.length; k++) {
      const i = m.ref[k]!;
      const j = m.query[k]!;
      const x = ix.x[i]! / width - 0.5;
      const y = ix.y[i]! / UNIT - 0.5;
      const d = h[6]! * x + h[7]! * y + 1;
      const u = (h[0]! * x + h[1]! * y + h[2]!) / d;
      const v = (h[3]! * x + h[4]! * y + h[5]!) / d;
      const eu = f.x[j]! - u;
      const ev = f.y[j]! - v;
      const e = Math.hypot(eu, ev) / tall;
      if (e > tol) continue;
      used += m.weight[k]!;
      const w = m.weight[k]! * (1 - (e / tol) ** 2) ** 2;
      for (let a = 0; a < 2; a++) {
        J.fill(0);
        J[a * 3] = x / d;
        J[a * 3 + 1] = y / d;
        J[a * 3 + 2] = 1 / d;
        J[6] = (-x * (a ? v : u)) / d;
        J[7] = (-y * (a ? v : u)) / d;
        const r = a ? ev : eu;
        for (let q = 0; q < 8; q++) {
          if (!J[q]) continue;
          b[q]! += w * J[q]! * r;
          for (let s = 0; s < 8; s++) A[q * 8 + s]! += w * J[q]! * J[s]!;
        }
      }
    }
    if (used < 2) return 0;
    // hold on to the present shape where the matches say nothing
    for (let q = 0; q < 6; q++) A[q * 9]! += 0.02;
    A[54]! += tall * tall * 0.02;
    A[63]! += tall * tall * 0.02;
    solve(A, b, 8);
    for (let q = 0; q < 8; q++) h[q]! += b[q]!;
  }
  return used;
}

// ---------------------------------------------------------------- comparing the drawing

/** Line image of a flat TW x TH patch; the same settings make the stored templates. */
export function templateImage(px: Float32Array): Float32Array {
  return lineImage({ w: TW, h: TH, px }, 0, 3, 7, 8);
}

/** Lays the card at `h` flat, with `pad` cells of its surroundings on every side. */
function flatten(h: Homography, pyr: Gray[], pad = 0): Float32Array {
  const tall = Math.hypot(h[1]!, h[4]!);
  const wide = Math.hypot(h[0]!, h[3]!);
  let l = 0;
  while (l + 1 < pyr.length && Math.min(tall / TH, wide / TW) / STEP ** (l + 1) > 0.9) l++;
  const g = pyr[l]!;
  const kx = g.w / pyr[0]!.w;
  const ky = g.h / pyr[0]!.h;
  const out = new Float32Array((TW + 2 * pad) * (TH + 2 * pad));
  let o = 0;
  for (let ty = -pad; ty < TH + pad; ty++) {
    const y = (ty + 0.5) / TH - 0.5;
    for (let tx = -pad; tx < TW + pad; tx++) {
      const x = (tx + 0.5) / TW - 0.5;
      const d = h[6]! * x + h[7]! * y + 1;
      let u = ((h[0]! * x + h[1]! * y + h[2]!) / d + 0.5) * kx - 0.5;
      let v = ((h[3]! * x + h[4]! * y + h[5]!) / d + 0.5) * ky - 0.5;
      u = u < 0 ? 0 : u > g.w - 1.001 ? g.w - 1.001 : u;
      v = v < 0 ? 0 : v > g.h - 1.001 ? g.h - 1.001 : v;
      const i = (v | 0) * g.w + (u | 0);
      const fx = u - (u | 0);
      const fy = v - (v | 0);
      const top = g.px[i]! + (g.px[i + 1]! - g.px[i]!) * fx;
      const low = g.px[i + g.w]! + (g.px[i + g.w + 1]! - g.px[i + g.w]!) * fx;
      out[o++] = top + (low - top) * fy;
    }
  }
  return out;
}

const AX0 = Math.round(ART.x0 * TW);
const AX1 = Math.round(ART.x1 * TW);
const AY0 = Math.round(ART.y0 * TH);
const AY1 = Math.round(ART.y1 * TH);
const BLOCK = 10;
/** How far `track` looks around, in template cells: about a tenth of the card height. */
const REACH = 13;

/** Agreement of two line images, block by block. The worst quarter is left out: glare, a finger, another card. */
function agree(a: Float32Array, t: Float32Array): number {
  const rs: number[] = [];
  for (let y0 = AY0; y0 + BLOCK <= AY1; y0 += BLOCK) {
    for (let x0 = AX0; x0 + BLOCK <= AX1; x0 += BLOCK) {
      let aa = 0, tt = 0, at = 0;
      for (let y = y0; y < y0 + BLOCK; y++) {
        for (let i = y * TW + x0; i < y * TW + x0 + BLOCK; i++) {
          aa += a[i]! * a[i]!;
          tt += t[i]! * t[i]!;
          at += a[i]! * t[i]!;
        }
      }
      rs.push(at / Math.sqrt((aa + 5) * (tt + 5)));
    }
  }
  rs.sort((p, q) => q - p);
  const n = Math.round(rs.length * 0.75);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += rs[i]!;
  return sum / n;
}

/** h ∘ e: a small change made in card coordinates. */
function compose(h: Homography, e: number[]): Homography {
  const next = new Float64Array(9);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) next[r * 3 + c] = h[r * 3]! * e[c]! + h[r * 3 + 1]! * e[3 + c]! + h[r * 3 + 2]! * e[6 + c]!;
  for (let q = 0; q < 9; q++) next[q]! /= next[8]!;
  return next;
}

/** Whole-card shift since the last frame: tries every offset up to REACH cells on a thinned-out grid. */
function shift(p: { card: number; h: Homography }, ix: Index, pyr: Gray[]): void {
  const t = ix.templates[p.card]!;
  const w = TW + 2 * REACH;
  const a = lineImage({ w, h: TH + 2 * REACH, px: flatten(p.h, pyr, REACH) }, 1, 3, 7, 8);
  let best = -Infinity;
  let bx = 0;
  let by = 0;
  for (let dy = -REACH; dy <= REACH; dy++) {
    for (let dx = -REACH; dx <= REACH; dx++) {
      let sum = 0;
      for (let y = AY0; y < AY1; y += 3) {
        const row = (y + dy + REACH) * w + dx + REACH;
        for (let x = AX0 + (y % 3); x < AX1; x += 3) sum += a[row + x]! * t[y * TW + x]!;
      }
      if (sum > best) {
        best = sum;
        bx = dx;
        by = dy;
      }
    }
  }
  p.h = compose(p.h, [1, 0, bx / TW, 0, 1, by / TH, 0, 0, 1]);
}

/** Slides the placement until the drawings lie on each other (Gauss-Newton on the line images). */
function align(p: { card: number; h: Homography }, ix: Index, pyr: Gray[], rounds: number): number {
  const t = ix.templates[p.card]!;
  const N = (AX1 - AX0) * (AY1 - AY0);
  const J = new Float32Array(N * 8);
  const A = new Float64Array(64);
  let o = 0;
  for (let ty = AY0; ty < AY1; ty++) {
    for (let tx = AX0; tx < AX1; tx++, o += 8) {
      const i = ty * TW + tx;
      const gx = (t[i + 1]! - t[i - 1]!) * 0.5 * TW;
      const gy = (t[i + TW]! - t[i - TW]!) * 0.5 * TH;
      const x = (tx + 0.5) / TW - 0.5;
      const y = (ty + 0.5) / TH - 0.5;
      const d = gx * x + gy * y;
      J[o] = gx * x;
      J[o + 1] = gx * y;
      J[o + 2] = gx;
      J[o + 3] = gy * x;
      J[o + 4] = gy * y;
      J[o + 5] = gy;
      J[o + 6] = -d * x;
      J[o + 7] = -d * y;
    }
  }
  let best = -1;
  let keep = p.h;
  let h = p.h;
  for (let round = 0; ; round++) {
    const a = templateImage(flatten(h, pyr));
    const s = agree(a, t);
    if (s > best) {
      best = s;
      keep = h;
    } else if (s < best - 0.05) break;
    if (round === rounds) break;
    A.fill(0);
    const b = new Float64Array(8);
    o = 0;
    for (let ty = AY0; ty < AY1; ty++) {
      for (let tx = AX0; tx < AX1; tx++, o += 8) {
        const i = ty * TW + tx;
        const r = t[i]! - a[i]!;
        const w = 1 / (1 + r * r);
        for (let q = 0; q < 8; q++) {
          const wj = w * J[o + q]!;
          b[q]! += wj * r;
          for (let s2 = q; s2 < 8; s2++) A[q * 8 + s2]! += wj * J[o + s2]!;
        }
      }
    }
    for (let q = 0; q < 8; q++) {
      for (let s2 = 0; s2 < q; s2++) A[q * 8 + s2] = A[s2 * 8 + q]!;
      A[q * 9]! *= 1.02;
      A[q * 9]! += 50;
    }
    solve(A, b, 8);
    h = compose(h, [1 + b[0]!, b[1]!, b[2]!, b[3]!, 1 + b[4]!, b[5]!, b[6]!, b[7]!, 1]);
  }
  p.h = keep;
  return best;
}

// ---------------------------------------------------------------- public

interface Candidate {
  card: number;
  votes: number;
  used: number;
  score: number;
  h: Homography;
}

function pyramid(gray: Uint8Array, w: number, h: number): Gray[] {
  const k = Math.min(1, WORK / Math.max(w, h));
  const g = resize({ w, h, px: Float32Array.from(gray) }, Math.round(w * k), Math.round(h * k));
  const pyr = [g];
  for (let l = 1; l < LEVELS; l++) pyr.push(resize(pyr[l - 1]!, Math.round(g.w / STEP ** l), Math.round(g.h / STEP ** l)));
  return pyr;
}

/** All cards worth a look, best first; `skip` leaves one card out (tests only). */
export function candidates(gray: Uint8Array, w: number, h: number, ix: Index, skip = -1): { list: Candidate[]; w: number; h: number } {
  const pyr = pyramid(gray, w, h);
  const g = pyr[0]!;
  const f = extract(g, LEVELS, FRAME_FEATURES, ix.pattern);
  // a first look with a part of the features, then all of them for the cards that did best
  const first: Placement[] = [];
  const none: Placement = { card: 0, votes: 0, h: new Float64Array(9), matches: { ref: [], query: [], weight: [] } };
  for (let c = 0; c < ix.ids.length; c++) {
    if (skip >= 0 && ix.ids[c] === ix.ids[skip]) continue;
    const m: Matches = { ref: [], query: [], weight: [] };
    match(f, ix, c, 0, FIRST_LOOK, m);
    first.push(vote(c, m, f, ix) ?? { ...none, card: c, votes: m.ref.length ? 0.1 : 0, matches: m });
  }
  first.sort((a, b) => b.votes - a.votes);
  const places: Placement[] = [];
  for (const { card, matches } of first.slice(0, SHORTLIST)) {
    match(f, ix, card, FIRST_LOOK, Infinity, matches);
    const p = vote(card, matches, f, ix);
    if (p) places.push(p);
  }
  places.sort((a, b) => b.votes - a.votes);
  const list: Candidate[] = [];
  for (const p of places.slice(0, TRIED)) {
    const used = fit(p, f, ix);
    if (!used) continue;
    const score = align(p, ix, pyr, 6);
    list.push({ card: p.card, votes: p.votes, used, score, h: p.h });
  }
  list.sort((a, b) => b.score - a.score);
  return { list, w: g.w, h: g.h };
}

/**
 * When to speak up. On frames without the card the best wrong drawing reached 0.47 (dev set), and only
 * with two or three stray matches; see scripts/own-cards/README.md before moving these.
 */
const SURE = 0.53;
const LIKELY = 0.46;
const MIN_USED = 2.5;
const LIKELY_USED = 5;
const MIN_MARGIN = 0.12;

/** Corners in input pixels, or null when they cannot be a card seen by a camera. */
function corners(h: Homography, scale: number): Point[] | null {
  const q = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]): Point => {
    const d = h[6]! * x! + h[7]! * y! + 1;
    if (d <= 0.2) return [NaN, NaN];
    return [((h[0]! * x! + h[1]! * y! + h[2]!) / d + 0.5) / scale - 0.5, ((h[3]! * x! + h[4]! * y! + h[5]!) / d + 0.5) / scale - 0.5];
  });
  const side = (a: number, b: number) => Math.hypot(q[a]![0] - q[b]![0], q[a]![1] - q[b]![1]);
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i]!;
    const [bx, by] = q[(i + 1) % 4]!;
    const [cx, cy] = q[(i + 2) % 4]!;
    if (!((bx - ax) * (cy - by) - (by - ay) * (cx - bx) > 0)) return null; // not convex, or mirrored
  }
  const wide = side(0, 1) + side(3, 2);
  const tall = side(0, 3) + side(1, 2);
  const lean = Math.max(side(0, 1) / side(3, 2), side(3, 2) / side(0, 1), side(0, 3) / side(1, 2), side(1, 2) / side(0, 3));
  if (wide / tall < 0.3 || wide / tall > 1.25 || lean > 2.2) return null;
  return q;
}

/** Every card in the frame that is certain, the one nearest the middle of the frame first. */
export function recognizeAll(gray: Uint8Array, w: number, h: number, index: Index): Recognition[] {
  return decide(candidates(gray, w, h, index), w, h, index);
}

/** The card the camera is pointed at, or null: "I do not know" beats a wrong name. */
export function recognize(gray: Uint8Array, w: number, h: number, index: Index): Recognition | null {
  return recognizeAll(gray, w, h, index)[0] ?? null;
}

export function decide(found: { list: Candidate[]; w: number; h: number }, w: number, h: number, index: Index): Recognition[] {
  const placed = found.list.map((c) => ({ c, id: index.ids[c.card]!, quad: corners(c.h, found.w / w) }));
  const out: (Recognition & { off: number })[] = [];
  for (const { c, id, quad } of placed) {
    if (!quad || c.used < MIN_USED || c.score < (c.used >= LIKELY_USED ? LIKELY : SURE)) continue;
    const mid = centre(quad);
    if (out.some((o) => o.cardId === id || inside(mid, o.quad))) continue;
    // rivals are other cards claiming the same place, not the neighbours in a spread
    let rival = 0;
    for (const o of placed) if (o.id !== id && o.quad && o.c.score > rival && inside(centre(o.quad), quad)) rival = o.c.score;
    const margin = Math.max(0, c.score - rival);
    // two known cards can lie across each other: both are then well supported
    if (margin < MIN_MARGIN && c.used < 12) continue;
    out.push({
      cardId: id,
      deck: index.decks[c.card]!,
      ...facing(quad),
      quad,
      score: c.score,
      margin,
      off: Math.hypot(mid[0] - w / 2, mid[1] - h / 2),
    });
  }
  return out.sort((a, b) => a.off - b.off).map(({ off: _, ...r }) => r);
}

/**
 * Follows a card that was just recognised into the next frame, at a fraction of the cost of `recognize`.
 * Null when it moved too far or left; then recognise again. It never switches to another card.
 */
export function track(gray: Uint8Array, w: number, h: number, last: Recognition, index: Index): Recognition | null {
  const card = index.ids.findIndex((id, c) => id === last.cardId && index.decks[c] === last.deck);
  if (card < 0) return null;
  const pyr = pyramid(gray, w, h);
  const scale = pyr[0]!.w / w;
  const p = { card, h: placementOf(last.quad.map(([x, y]): Point => [(x + 0.5) * scale - 0.5, (y + 0.5) * scale - 0.5])) };
  shift(p, index, pyr);
  const score = align(p, index, pyr, 6);
  const quad = score < SURE ? null : corners(p.h, scale);
  return quad && { ...last, ...facing(quad), quad, score };
}

/** The placement that puts the card's corners on `q`. */
function placementOf(q: Point[]): Homography {
  const A = new Float64Array(64);
  const b = new Float64Array(8);
  [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([x, y], i) => {
    const [u, v] = q[i]!;
    A.set([x!, y!, 1, 0, 0, 0, -u * x!, -u * y!], i * 16);
    A.set([0, 0, 0, x!, y!, 1, -v * x!, -v * y!], i * 16 + 8);
    b[2 * i] = u;
    b[2 * i + 1] = v;
  });
  solve(A, b, 8);
  return Float64Array.of(...b, 1);
}

function facing(q: Point[]): { angle: number; orientation: "upright" | "reversed" } {
  const x = q[0]![0] + q[1]![0] - q[2]![0] - q[3]![0];
  const y = q[0]![1] + q[1]![1] - q[2]![1] - q[3]![1];
  const angle = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
  return { angle, orientation: angle > 90 && angle < 270 ? "reversed" : "upright" };
}

function centre(q: Point[]): Point {
  return [(q[0]![0] + q[1]![0] + q[2]![0] + q[3]![0]) / 4, (q[0]![1] + q[1]![1] + q[2]![1] + q[3]![1]) / 4];
}

function inside(p: Point, q: Point[]): boolean {
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = q[i]!;
    const [bx, by] = q[(i + 1) % 4]!;
    if ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax) < 0) return false;
  }
  return true;
}

/**
 * Tells why a frame is hard to read. Advice only: show it while `recognize` returns null, never use it
 * to skip recognition, which still works in frames this calls dark or blurry.
 */
export function frameQuality(gray: Uint8Array, w: number, h: number): FrameQuality {
  const step = Math.max(1, Math.round(Math.max(w, h) / 480));
  let sum = 0;
  let fine = 0;
  let coarse = 0;
  let n = 0;
  // the middle of the frame, where the card is
  for (let y = Math.round(h * 0.15); y < h * 0.85 - 6 * step; y += 2 * step) {
    for (let x = Math.round(w * 0.15); x < w * 0.85 - 6 * step; x += 2 * step) {
      const i = y * w + x;
      const v = gray[i]!;
      sum += v;
      fine += (gray[i + 2 * step]! - v) ** 2 + (gray[i + 2 * step * w]! - v) ** 2;
      coarse += (gray[i + 6 * step]! - v) ** 2 + (gray[i + 6 * step * w]! - v) ** 2;
      n++;
    }
  }
  const brightness = sum / Math.max(1, n);
  const contrast = Math.sqrt(coarse / Math.max(1, 2 * n));
  const sharpness = Math.sqrt(fine / Math.max(1, coarse));
  const reason = brightness < 32 ? "dark" : contrast < 5 ? "flat" : sharpness < 0.5 ? "blurry" : null;
  return { ok: reason === null, reason, brightness, sharpness };
}
