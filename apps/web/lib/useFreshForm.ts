import { useLayoutEffect, useState } from "react";
import { FRESH_FORM_PARAM } from "./freshStart";

/**
 * Whether the address carries `?fresh=1` (lib/freshStart.ts FRESH_FORM_PARAM): undefined until read, before the first
 * paint (the address is read in a layout effect, as lib/useFlowVisit.ts reads `?new=1`, so a server render and
 * hydration match). Nothing is stored and the address is left as it is.
 */
export function useFreshForm(): boolean | undefined {
  const [fresh, setFresh] = useState<boolean>();
  useLayoutEffect(() => setFresh(new URLSearchParams(window.location.search).get(FRESH_FORM_PARAM) === "1"), []);
  return fresh;
}
