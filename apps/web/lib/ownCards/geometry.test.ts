import { describe, expect, it } from "vitest";
import { cardToScreen, fitQuad, lerpQuad, scaleQuad, visibleCrop, type Quad } from "./geometry";

const near = (got: readonly number[], want: readonly number[]) => got.forEach((value, i) => expect(value).toBeCloseTo(want[i]!, 6));

describe("cardToScreen", () => {
  const tilted: Quad = [[100, 80], [220, 95], [240, 300], [70, 280]];

  it("puts the four printed corners on the four seen ones", () => {
    const map = cardToScreen(tilted);
    near(map([0, 0]), tilted[0]);
    near(map([1, 0]), tilted[1]);
    near(map([1, 1]), tilted[2]);
    near(map([0, 1]), tilted[3]);
  });

  it("meets the diagonals in the middle of the card, not of the seen shape", () => {
    // The centre of a tilted card is where its seen diagonals cross.
    const [x, y] = cardToScreen(tilted)([0.5, 0.5]);
    const on = ([ax, ay]: readonly number[], [bx, by]: readonly number[]) => (bx! - ax!) * (y - ay!) - (by! - ay!) * (x - ax!);
    expect(on(tilted[0], tilted[2])).toBeCloseTo(0, 5);
    expect(on(tilted[1], tilted[3])).toBeCloseTo(0, 5);
  });

  it("is plain scaling for a card seen straight on, and turns with a reversed one", () => {
    near(cardToScreen([[0, 0], [60, 0], [60, 104], [0, 104]])([0.25, 0.5]), [15, 52]);
    near(cardToScreen([[60, 104], [0, 104], [0, 0], [60, 0]])([0.25, 0.5]), [45, 52]);
  });
});

describe("quads and crops", () => {
  it("moves part of the way, and scales", () => {
    const a: Quad = [[0, 0], [10, 0], [10, 20], [0, 20]];
    expect(lerpQuad(a, scaleQuad(a, 3), 0.5)).toEqual(scaleQuad(a, 2));
  });

  it("lays a photo's quad where the photo is shown whole", () => {
    // 600 x 800 in a 390 x 400 window: half the size, 45 from the left.
    expect(fitQuad([[0, 0], [600, 0], [600, 800], [0, 800]], { width: 600, height: 800 }, { width: 390, height: 400 })).toEqual([[45, 0], [345, 0], [345, 400], [45, 400]]);
  });

  it("takes the part of the camera's picture the window shows", () => {
    expect(visibleCrop({ width: 1280, height: 720 }, { width: 300, height: 400 })).toEqual({ x: 370, y: 0, width: 540, height: 720 });
    expect(visibleCrop({ width: 720, height: 1280 }, { width: 300, height: 400 })).toEqual({ x: 0, y: 160, width: 720, height: 960 });
  });
});
