import type { Orientation } from "@starlog/core";
import type { Quad } from "./geometry";

/** What stands between the camera and a card it can name; null when nothing does. */
export type FrameTrouble = "dark" | "blurred" | null;

export interface Look {
  /** `lying`: on its side, so which way up it was drawn is for the visitor to say. */
  hit: { cardId: string; orientation: Orientation; quad: Quad; lying: boolean } | null;
  trouble: FrameTrouble;
  /** Nothing certain, but these come nearest, best first: to be offered as a question, never as an answer. */
  maybe?: string[];
}

export interface Recognizer {
  /** Names the card in the picture, or none it is not sure of. The pixels are handed over to the worker. Rejects once the worker has died. */
  look(image: ImageData): Promise<Look>;
}

/** The card index (about 800 KB) that has not come by then is not waited for: the visitor is told, and can try again. */
export const OPEN_MS = 30_000;

export type WorkerAnswer = { id: number; look: Look } | { ready: boolean };

/**
 * Starts the card recogniser in a worker of its own: it runs on the visitor's device, and no picture leaves it.
 * Rejects when the browser has no workers or the card index does not load (in time). `halt` lets it go at any time, with an
 * AbortError while the index is still coming: the next try must not share a slow line with it.
 */
export function openRecognizer(halt?: AbortSignal): Promise<Recognizer> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./recognize.worker.ts", import.meta.url), { type: "module" });
    const waiting = new Map<number, { done: (look: Look) => void; fail: (error: Error) => void }>();
    let next = 0;
    let dead: Error | null = null;
    const timer = setTimeout(() => (worker.terminate(), reject(new Error("card index too slow"))), OPEN_MS);
    halt?.addEventListener("abort", () => (clearTimeout(timer), worker.terminate(), reject(halt.reason)));
    worker.onerror = () => {
      clearTimeout(timer);
      worker.terminate();
      dead = new Error("recognizer failed");
      waiting.forEach(({ fail }) => fail(dead!));
      waiting.clear();
      reject(dead);
    };
    worker.onmessage = ({ data }: MessageEvent<WorkerAnswer>) => {
      if ("ready" in data) {
        clearTimeout(timer);
        if (!data.ready) return void (worker.terminate(), reject(new Error("card index failed")));
        resolve({
          look: (image) =>
            new Promise((done, fail) => {
              if (dead) return fail(dead);
              const id = next++;
              waiting.set(id, { done, fail });
              worker.postMessage({ id, width: image.width, height: image.height, pixels: image.data.buffer }, [image.data.buffer]);
            }),
        });
        return;
      }
      waiting.get(data.id)?.done(data.look);
      waiting.delete(data.id);
    };
  });
}
