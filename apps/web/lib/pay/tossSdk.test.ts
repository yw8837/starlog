// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

/** A fresh module each time: the loader keeps its one load between calls. */
const fresh = async () => {
  vi.resetModules();
  return import("./tossSdk");
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("loadTossSdk", () => {
  it("asks for the script again after one that loaded without TossPayments (다시 시도 is never a dead button)", async () => {
    const scripts: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
      scripts.push(node as unknown as HTMLScriptElement);
      return node;
    });
    const { loadTossSdk, TOSS_SDK_URL } = await fresh();
    const first = loadTossSdk();
    expect(scripts).toHaveLength(1);
    expect(scripts[0]!.src).toBe(TOSS_SDK_URL);
    scripts[0]!.onload!(new Event("load"));
    await expect(first).rejects.toThrow("TossPayments missing");
    const factory = vi.fn();
    const second = loadTossSdk();
    expect(scripts).toHaveLength(2);
    vi.stubGlobal("TossPayments", factory);
    scripts[1]!.onload!(new Event("load"));
    await expect(second).resolves.toBe(factory);
  });

  it("loads the script once while it is on its way", async () => {
    const scripts: HTMLScriptElement[] = [];
    vi.spyOn(document.head, "appendChild").mockImplementation((node) => {
      scripts.push(node as unknown as HTMLScriptElement);
      return node;
    });
    const { loadTossSdk } = await fresh();
    const a = loadTossSdk();
    const b = loadTossSdk();
    expect(a).toBe(b);
    expect(scripts).toHaveLength(1);
  });
});
