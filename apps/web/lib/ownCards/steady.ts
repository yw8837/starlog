/** What the camera saw in one frame, reduced to what a person would call the same card. */
export interface Sighting {
  cardId: string;
  orientation: "upright" | "reversed";
}

/** The same card, the same way up, this many frames in a row before the screen names it. */
export const STEADY_FRAMES = 3;
/** Frames without it before the screen stops saying it is there (a hand passing over, one blurred frame). */
export const LOST_FRAMES = 4;

const key = (seen: Sighting | null) => (seen ? `${seen.cardId}|${seen.orientation}` : null);

/**
 * Says a card only once the camera has seen it the same way several frames in a row, and lets it go only after several
 * without it: one wrong frame never shows a wrong name. Returns the card that stands after each frame.
 */
export function steadyCard<T extends Sighting>() {
  let standing: T | null = null;
  let candidate: string | null = null;
  let run = 0;
  let missed = 0;
  return (seen: T | null): T | null => {
    const now = key(seen);
    if (now !== null && now === key(standing)) {
      standing = seen;
      candidate = null;
      missed = 0;
      return standing;
    }
    missed += 1;
    if (now === null) candidate = null;
    else if (now === candidate) run += 1;
    else {
      candidate = now;
      run = 1;
    }
    if (now !== null && run >= STEADY_FRAMES) {
      standing = seen;
      candidate = null;
      missed = 0;
    } else if (missed >= LOST_FRAMES) standing = null;
    return standing;
  };
}
