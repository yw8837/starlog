import { describe, expect, it } from "vitest";
import { LOST_FRAMES, STEADY_FRAMES, steadyCard, type Sighting } from "./steady";

const A: Sighting = { cardId: "cups-02", orientation: "upright" };
const B: Sighting = { cardId: "cups-03", orientation: "upright" };
const run = (frames: (Sighting | null)[]) => {
  const next = steadyCard();
  return frames.map((frame) => next(frame)?.cardId ?? null);
};

describe("steadyCard", () => {
  it("names a card only after enough frames in a row", () => {
    expect(run(Array(STEADY_FRAMES).fill(A))).toEqual([...Array(STEADY_FRAMES - 1).fill(null), "cups-02"]);
  });

  it("never names one that flickers, or the same card seen both ways up", () => {
    expect(run([A, B, A, B, A, B, A, B]).every((id) => id === null)).toBe(true);
    const turned: Sighting = { ...A, orientation: "reversed" };
    expect(run([A, turned, A, turned, A, turned]).every((id) => id === null)).toBe(true);
    expect(run([A, A, null, A, A, null]).every((id) => id === null)).toBe(true);
  });

  it("holds through a blurred frame, and one wrong frame changes nothing", () => {
    expect(run([A, A, A, null, A, B, A]).slice(2)).toEqual(Array(5).fill("cups-02"));
  });

  it("lets go once the card is gone, and moves to the next one", () => {
    expect(run([A, A, A, ...Array(LOST_FRAMES).fill(null)]).at(-1)).toBeNull();
    expect(run([A, A, A, B, B, B]).at(-1)).toBe("cups-03");
  });
});
