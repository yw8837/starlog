"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { resultEntryEn, trackEn, trackEnWhenReady, type EnTool } from "@/lib/analytics.en";

/** The pricing CTA's link (EnPricingCta): `paid_cta_click` with the tool and item_id "pricing" when followed (only with consent). */
export function EnPricingLink({ href, tool, className, children }: { href: string; tool: EnTool; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={className} onClick={() => trackEn("paid_cta_click", { tool, item_id: "pricing" })}>
      {children}
    </Link>
  );
}

/**
 * `free_result_view` as a server-rendered free result mounts (the birth card's page): one per mount, so key it by the result
 * for a move from one card to another to count. Renders nothing.
 */
export function EnFreeResultView({ tool }: { tool: EnTool }) {
  useEffect(() => trackEnWhenReady("free_result_view", { tool, entry: resultEntryEn(tool) }), [tool]);
  return null;
}
