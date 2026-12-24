/**
 * 돌봄 모드 on the screen (owner 2026-10-31): a generation whose body says `care: true` (lib/api/stream.ts) signals
 * the one CareBanner in the root layout, so every reading screen gets the helplines without each one wiring them.
 */
const EVENT = "starlog:care";

/** `shown`: this screen has the helplines on it already (a refused reading, /now), so the banner stays closed. */
export function signalCare(shown = false): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { shown } }));
}

export function onCareSignal(listener: (shown: boolean) => void): () => void {
  const heard = (event: Event) => listener((event as CustomEvent<{ shown?: boolean } | null>).detail?.shown === true);
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
