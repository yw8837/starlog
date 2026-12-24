import type { Look, WorkerAnswer } from "./recognizer";
import { candidates, decide, frameQuality, loadIndex, track, type Recognition } from "./engine";
import type { Quad } from "./geometry";

/** Names tarot cards off the main thread, so the camera's picture never stutters. Everything stays in this worker. */
const INDEX_URL = "/own-cards/cards.bin";
const TROUBLE = { dark: "dark", blurry: "blurred", flat: null } as const;

const post = (answer: WorkerAnswer) => postMessage(answer);
let index: ReturnType<typeof loadIndex> | null = null;

void fetch(INDEX_URL)
  .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
  .then((buffer) => {
    index = loadIndex(buffer);
    post({ ready: true });
  })
  .catch(() => post({ ready: false }));

/** The card of the last frame, and how many frames in a row all 78 were compared and it was this one. */
let last: Recognition | null = null;
let sure = 0;
/** What came nearest in the last full look. */
let near: string[] = [];
/** Below this a drawing has next to nothing in common with the picture. */
const NEAR = 0.3;

/** When all 78 are next compared although the card is still followed. */
let again = 0;
/** Between two such looks: this long at least, and this many times what one takes, so a slow phone keeps following smoothly. */
const AGAIN_MS = 1000;
const AGAIN_TIMES = 5;

/**
 * A full look takes several times as long as following a card: once two of those agree, the card is followed, and only now
 * and then compared with all 78 again. A followed card half out of sight would otherwise keep its name over the new one
 * the camera has moved to.
 */
function find(gray: Uint8Array, width: number, height: number): Recognition | null {
  if (!index) return null;
  const followed = last && sure >= 2 ? track(gray, width, height, last, index) : null;
  const started = performance.now();
  if (followed && started < again) return (last = followed);
  const all = candidates(gray, width, height, index);
  const found = decide(all, width, height, index)[0] ?? null;
  const ended = performance.now();
  again = ended + Math.max(AGAIN_MS, AGAIN_TIMES * (ended - started));
  if (followed && (!found || (found.cardId === followed.cardId && found.orientation === followed.orientation))) return (last = followed);
  const { ids } = index;
  near = [...new Set(all.list.filter((c) => c.score > NEAR).map((c) => ids[c.card]!))].slice(0, 3);
  // Turned over, or first read the wrong way up: it is followed again only once two full looks agree on that too.
  sure = found && found.cardId === last?.cardId && found.orientation === last.orientation ? sure + 1 : 1;
  return (last = found);
}

function look(pixels: Uint8ClampedArray, width: number, height: number): Look {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (pixels[p]! * 77 + pixels[p + 1]! * 150 + pixels[p + 2]! * 29) >> 8;
  const found = find(gray, width, height);
  if (found) {
    const lying = Math.abs((found.angle % 180) - 90) < 30;
    return { hit: { cardId: found.cardId, orientation: found.orientation, quad: found.quad as unknown as Quad, lying }, trouble: null };
  }
  const { reason } = frameQuality(gray, width, height);
  return { hit: null, trouble: reason && TROUBLE[reason], maybe: near };
}

addEventListener("message", ({ data }: MessageEvent<{ id: number; width: number; height: number; pixels: ArrayBuffer }>) => {
  post({ id: data.id, look: look(new Uint8ClampedArray(data.pixels), data.width, data.height) });
});
