import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OPEN_MS, openRecognizer } from "./recognizer";

type Heard = { onmessage?: (event: { data: unknown }) => void; onerror?: () => void; terminate: ReturnType<typeof vi.fn>; postMessage: ReturnType<typeof vi.fn> };
let worker: Heard;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    "Worker",
    class {
      terminate = vi.fn();
      postMessage = vi.fn();
      constructor() {
        worker = this as unknown as Heard;
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("opening the recogniser", () => {
  it("gives up on a card index that does not come, and stops the worker", async () => {
    const opening = openRecognizer();
    const said = expect(opening).rejects.toThrow("too slow");
    await vi.advanceTimersByTimeAsync(OPEN_MS);
    await said;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("stays open once the index has come, until it is let go", async () => {
    const halt = new AbortController();
    const opening = openRecognizer(halt.signal);
    worker.onmessage!({ data: { ready: true } });
    await opening;
    await vi.advanceTimersByTimeAsync(2 * OPEN_MS);
    expect(worker.terminate).not.toHaveBeenCalled();
    halt.abort();
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("stops at once when it is let go while the index is still coming", async () => {
    const halt = new AbortController();
    const said = expect(openRecognizer(halt.signal)).rejects.toMatchObject({ name: "AbortError" });
    halt.abort();
    await said;
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(OPEN_MS);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it("says so when the index cannot be had or the worker breaks", async () => {
    const missing = openRecognizer();
    worker.onmessage!({ data: { ready: false } });
    await expect(missing).rejects.toThrow("index");
    const broken = openRecognizer();
    worker.onerror!();
    await expect(broken).rejects.toThrow("failed");
  });
});
