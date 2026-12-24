import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { CARDS } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { frameQuality, loadIndex, recognize, recognizeAll, track, type Point } from "./engine";

const here = (name: string) => readFileSync(new URL(name, import.meta.url));
const file = here("../../public/own-cards/cards.bin");
const buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer;
const index = loadIndex(buffer);
const { w, h, frames } = JSON.parse(here("./fixtures/test-frames.json").toString()) as {
  w: number;
  h: number;
  frames: { from: string; cards: string[]; deck: string | null; quad: Point[] | null }[];
};
const raw = new Uint8Array(gunzipSync(here("./fixtures/test-frames.bin.gz")));
const gray = (i: number) => raw.subarray(i * w * h, (i + 1) * w * h);
const cornerError = (a: Point[], b: Point[]) => Math.max(...a.map((p, k) => Math.hypot(p[0] - b[k]![0], p[1] - b[k]![1])));

describe("card index", () => {
  it("holds the 78 cards the app knows, under 1 MB", () => {
    expect(buffer.byteLength).toBeLessThan(1_000_000);
    expect([...index.ids].sort()).toEqual(CARDS.map((card) => card.id).sort());
  });

  it("refuses a file that is not an index", () => {
    expect(() => loadIndex(new ArrayBuffer(64))).toThrow("not a card index");
  });
});

describe("recognize", () => {
  frames.forEach((f, i) => {
    if (f.deck === "starlog") return; // our own drawings are not printed yet, so the index leaves them out
    if (!f.cards.length) {
      it(`says nothing about ${f.from}`, () => expect(recognize(gray(i), w, h, index)).toBeNull());
      return;
    }
    it(`reads ${f.from}: ${f.cards.join(", ")}`, () => {
      const all = recognizeAll(gray(i), w, h, index);
      expect(all.map((r) => r.cardId).sort()).toEqual([...f.cards].sort());
      const r = all.find((x) => x.cardId === f.cards[0])!;
      expect(r.deck).toBe(f.deck);
      expect(cornerError(r.quad, f.quad!)).toBeLessThan(6);
      const down = f.quad![0]![1] + f.quad![1]![1] > f.quad![2]![1] + f.quad![3]![1];
      expect(r.orientation).toBe(down ? "reversed" : "upright");
    });
  });

  it("reports the turn of a card lying sideways", () => {
    const r = recognize(gray(frames.findIndex((f) => f.from.startsWith("rws-sideways"))), w, h, index)!;
    expect(Math.min(Math.abs(r.angle - 90), Math.abs(r.angle - 270))).toBeLessThan(25);
  });

  it("gives the same answer twice", () => {
    expect(recognize(gray(0), w, h, index)).toEqual(recognize(gray(0), w, h, index));
  });

  it("survives blank and tiny frames", () => {
    expect(recognize(new Uint8Array(w * h), w, h, index)).toBeNull();
    expect(recognize(new Uint8Array(w * h).fill(255), w, h, index)).toBeNull();
    expect(recognize(new Uint8Array(32 * 24).fill(90), 32, 24, index)).toBeNull();
  });
});

describe("track", () => {
  const last = recognize(gray(0), w, h, index)!;

  it("finds the card again after it moved", () => {
    const moved = { ...last, quad: last.quad.map(([x, y]): Point => [x + 14, y - 11]) };
    const r = track(gray(0), w, h, moved, index)!;
    expect(r.cardId).toBe(last.cardId);
    expect(cornerError(r.quad, last.quad)).toBeLessThan(3);
  });

  it("lets go when another card lies there, or none", () => {
    for (const i of [1, 2, 3, frames.findIndex((f) => !f.cards.length)]) expect(track(gray(i), w, h, last, index)).toBeNull();
  });
});

describe("frameQuality", () => {
  it("tells dark, flat and usable frames apart", () => {
    expect(frameQuality(gray(0), w, h).ok).toBe(true);
    expect(frameQuality(gray(0).map((v) => v / 8), w, h).reason).toBe("dark");
    expect(frameQuality(new Uint8Array(w * h).fill(128), w, h).reason).toBe("flat");
  });
});
