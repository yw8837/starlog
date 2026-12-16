"use client";

import { useEffect } from "react";
import { resultEntry, trackKoWhenReady, type KoTool } from "@/lib/analytics.ko";

/**
 * `free_result_view` as a free tool's result page mounts (a server page cannot call gtag): one per mount, so key it by the
 * result (the 일주, the card) for a move from one result to another to count. `entry` tells a result opened from the tool's
 * form on this page load from one landed on straight (a shared link, a search). Renders nothing.
 */
export function FreeResultView({ tool }: { tool: KoTool }) {
  useEffect(() => trackKoWhenReady("free_result_view", { tool, entry: resultEntry(tool) }), [tool]);
  return null;
}
