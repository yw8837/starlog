"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { noteRoute } from "@/lib/lastRoute";
import { pruneSajuTeasers } from "@/lib/reading/teaserCache";
import { pruneFlowBackup } from "@/lib/flowBackupPrune";

/**
 * The English pages' route tracker (plan 2026-12-02, before Stage 3): three things of the Korean RouteTracker
 * (RouteTracker.tsx), at the same moments. It remembers the route on screen (lib/lastRoute.ts) in a passive effect, and
 * once per page load drops the saju teasers past their time (lib/reading/teaserCache.ts) and the tarot draw kept for a
 * login past its hour (lib/flowBackupPrune.ts), as the privacy policy promises.
 * A module of its own: RouteTracker.tsx also prunes the match flow, a module no English file may reach
 * (lib/i18n/enLinks.test.tsx).
 */
export function EnRouteTracker() {
  const pathname = usePathname();
  useEffect(() => {
    noteRoute(pathname);
  }, [pathname]);
  useEffect(() => {
    pruneSajuTeasers();
    pruneFlowBackup();
  }, []);
  return null;
}
