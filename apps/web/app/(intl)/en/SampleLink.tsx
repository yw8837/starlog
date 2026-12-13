"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { trackEn } from "@/lib/analytics.en";

/**
 * A link to a reading's sample (the home's product row → /en/pricing#sample-<id>) that sends `sample_open` with the reading as
 * item_id when followed (design 11, review S3; nothing without the visitor's consent). The samples printed inside a lock or a
 * landing are on screen without a step of their own, so they send nothing beyond the lock's lock_view.
 */
export function SampleLink({ href, itemId, className, children }: { href: string; itemId: string; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={className} onClick={() => trackEn("sample_open", { item_id: itemId })}>
      {children}
    </Link>
  );
}
