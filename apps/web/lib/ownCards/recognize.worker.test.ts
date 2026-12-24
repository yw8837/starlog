import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WorkerAnswer } from "./recognizer";

/** What the engine would say: the card followed from the last frame, and the one a look at all 78 finds. */
let followed: string | null = null;
let found: string | null = null;
let looks = 0;
/** Which way up a look at all 78 finds it. */
let turned: "upright" | "reversed" = "upright";
const card = (cardId: string | null, orientation = "upright") => cardId && { cardId, deck: "rws1909", orientation, angle: 0, quad: [], score: 0.9, margin: 0.3 };
vi.mock("./engine", () => ({
  loadIndex: () => ({ ids: [] }),
  track: () => card(followed),
  candidates: () => ({ list: [] }),
  decide: () => ((looks += 1), found ? [card(found, turned)] : []),
  frameQuality: () => ({ reason: null }),
}));

let ask: () => string | null;
let way: () => string | undefined;
let clock = 0;
beforeEach(async () => {
  followed = found = null;
  looks = 0;
  clock = 0;
  turned = "upright";
  vi.spyOn(performance, "now").mockImplementation(() => clock);
  let heard: (event: unknown) => void = () => undefined;
  const said: WorkerAnswer[] = [];
  vi.stubGlobal("fetch", async () => new Response(new ArrayBuffer(8)));
  vi.stubGlobal("postMessage", (answer: WorkerAnswer) => void said.push(answer));
  vi.stubGlobal("addEventListener", (_: string, listener: typeof heard) => void (heard = listener));
  vi.resetModules();
  await import("./recognize.worker");
  await vi.waitFor(() => expect(said).toEqual([{ ready: true }]));
  ask = () => {
    heard({ data: { id: 1, width: 1, height: 1, pixels: new ArrayBuffer(4) } });
    const last = said.at(-1)!;
    return "look" in last ? (last.look.hit?.cardId ?? null) : null;
  };
  way = () => {
    ask();
    const last = said.at(-1)!;
    return "look" in last ? last.look.hit?.orientation : undefined;
  };
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the recogniser's worker", () => {
  it("compares all 78 twice, then only follows, and looks at all of them again about once a second", () => {
    found = followed = "cups-01";
    for (let i = 0; i < 9; i++, clock += 100) expect(ask()).toBe("cups-01");
    expect(looks).toBe(2);
    clock = 1200;
    ask();
    expect(looks).toBe(3);
  });

  it("moves on to the card now under the camera although the last one can still be followed", () => {
    found = followed = "cups-01";
    ask();
    ask();
    found = "cups-02";
    expect(ask()).toBe("cups-01");
    clock = 1100;
    expect(ask()).toBe("cups-02");
  });

  it("takes the new word on which way up it lies, and follows again only once two looks agree", () => {
    found = followed = "cups-01";
    ask();
    ask();
    turned = "reversed";
    expect(way()).toBe("upright");
    clock = 1100;
    expect(way()).toBe("reversed");
    clock = 1200;
    expect(way()).toBe("reversed");
    expect(looks).toBe(4);
    clock = 1300;
    ask();
    expect(looks).toBe(4);
  });

  it("keeps following when the look at all of them finds nothing sure", () => {
    found = followed = "cups-01";
    ask();
    ask();
    found = null;
    clock = 1100;
    expect(ask()).toBe("cups-01");
    followed = null;
    expect(ask()).toBeNull();
  });
});
