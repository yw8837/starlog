import { readFileSync } from "node:fs";
export const TRAIN = "train";
export function refs() {
  const meta = JSON.parse(readFileSync("refs.json", "utf8"));
  const raw = readFileSync("refs.bin");
  let o = 0;
  return meta.map((m) => { const px = Float32Array.from(raw.subarray(o, o + m.w * m.h)); o += m.w * m.h; return { ...m, px }; });
}
export function loadSet(dir, name) {
  const j = JSON.parse(readFileSync(`${dir}/${name}.json`, "utf8"));
  const raw = readFileSync(`${dir}/${name}.bin`);
  const n = j.w * j.h;
  return j.gt.map((gt, i) => ({ gt, w: j.w, h: j.h, gray: new Uint8Array(raw.buffer, raw.byteOffset + i * n, n) }));
}
/** Homography from a w x h rectangle to a quad. */
export function squareTo(q, w, h) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, k = (dx1 * sy - sx * dy1) / d;
  return [(x1 - x0 + g * x1) / w, (x3 - x0 + k * x3) / h, x0, (y1 - y0 + g * y1) / w, (y3 - y0 + k * y3) / h, y0, g / w, k / h, 1];
}
export const apply = (H, x, y) => { const d = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d]; };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
