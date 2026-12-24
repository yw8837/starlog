// node bench.mjs <dir> <set>...   Table per condition; --loo also removes the true card and counts names given anyway.
import { readFileSync, appendFileSync } from "node:fs";
import * as E from "../../apps/web/lib/ownCards/engine.ts";
import { loadSet } from "./lib.mjs";
const args = process.argv.slice(2), LOO = args.includes("--loo"), [dir, ...sets] = args.filter((a) => !a.startsWith("--"));
const b = readFileSync(process.env.INDEX ?? "cards.bin"), ix = E.loadIndex(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const pc = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * q))] : NaN; };
const inQuad = (p, q) => q.every((a, i) => { const c = q[(i + 1) % 4]; return (c[0] - a[0]) * (p[1] - a[1]) - (c[1] - a[1]) * (p[0] - a[0]) >= 0; });
const wrongs = []; for (let i = 0; i < 25; i++) { const f = loadSet(dir, sets[0])[0]; E.recognize(f.gray, f.w, f.h, ix); }
console.log("| set | n | right % | none % | WRONG % | turn wrong | corner px mean/p95 | all cards seen % | loo wrong % | ms p50 | ms p95 |\n|---|---|---|---|---|---|---|---|---|---|---|");
for (const s of sets) {
  let n = 0, ok = 0, none = 0, bad = 0, turn = 0, lw = 0, seen = 0, all = 0; const err = [], ms = [];
  loadSet(dir, s).forEach(({ gt, w, h, gray }, i) => {
    n++; const t = performance.now(); const list = E.recognizeAll(gray, w, h, ix); ms.push(performance.now() - t); const r = list[0] ?? null;
    const truth = gt ? [gt, ...gt.others] : [];
    // in a spread the nearest card may be a neighbour: right when that card really lies there
    const mid = r && [0, 1].map((k) => r.quad.reduce((a, p) => a + p[k], 0) / 4);
    const hit = r && truth.find((g) => g.cardId === r.cardId && (!g.quad || inQuad(mid, g.quad)));
    const beside = r && gt?.nearby?.includes(r.cardId); if (!r || beside) none++; else if (!hit) { bad++; wrongs.push(`${s}#${i} ${gt?.cardId} -> ${r.cardId} ${r.score.toFixed(2)}`); } else {
      ok++; if (hit.quad) { const e = hit.quad.map((p, k) => Math.hypot(p[0] - r.quad[k][0], p[1] - r.quad[k][1])); err.push(e.reduce((a, v) => a + v, 0) / 4);
        if (hit === gt) { const [a, b2, c, d] = gt.quad; const up = (a[1] + b2[1]) < (c[1] + d[1]) ? "upright" : "reversed"; if (up !== r.orientation) turn++; } }
      else if (hit.angle !== undefined) { const d = Math.abs(((hit.angle - r.angle + 540) % 360) - 180); if (d > 45) turn++; } }
    for (const x of list) if (!truth.some((g) => g.cardId === x.cardId) && !gt?.nearby?.includes(x.cardId)) { if (x !== r) { wrongs.push(`${s}#${i} extra ${x.cardId} ${x.score.toFixed(2)}`); } }
    all += truth.length; seen += truth.filter((g) => list.some((x) => x.cardId === g.cardId)).length;
    if (LOO && gt) { const L = E.decide(E.candidates(gray, w, h, ix, ix.ids.indexOf(gt.cardId)), w, h, ix).filter((x) => !gt.others.some((o) => o.cardId === x.cardId) && !gt.nearby?.includes(x.cardId)); if (L.length) { lw++; wrongs.push(`${s}#${i} LOO ${gt.cardId} -> ${L[0].cardId} ${L[0].score.toFixed(2)}`); } }
  });
  const f = (v) => ((v / n) * 100).toFixed(1);
  const line = `| ${s} | ${n} | ${f(ok)} | ${f(none)} | ${f(bad)} | ${turn} | ${err.length ? pc(err, .5).toFixed(1) + " / " + pc(err, .95).toFixed(1) : "-"} | ${all ? ((seen / all) * 100).toFixed(1) : "-"} | ${LOO ? f(lw) : "-"} | ${pc(ms, .5).toFixed(0)} | ${pc(ms, .95).toFixed(0)} |`;
  console.log(line);
}
console.log("\nwrong:", wrongs.length ? wrongs.join("\n") : "none");
