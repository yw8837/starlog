"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { GA_MEASUREMENT_ID } from "@/lib/analytics";
import { chooseAnalytics, readChoice, subscribeChoice } from "@/lib/analyticsConsent";
import type koConsent from "@/lib/i18n/messages/ko/consent.json";
import { hrefIn } from "@/lib/i18n/scope";
import type { Shape } from "@/lib/i18n/shape";
import { gaRevisionInForce } from "@/lib/legal";
// The Korean banner's module on purpose: a module of its own split one more stylesheet <link> onto every Korean page
// (13th gate, 224 pages changed), since the two root layouts' CSS is chunked together.
import s from "./ConsentBanner.module.css";

/** The consent namespace's shape: the Korean file's keys (Korean defines the keys), string leaves. */
export type EnConsentCopy = Shape<typeof koConsent>;

/**
 * The English pages' consent banner (plan 2026-12-02 7.4): ConsentBanner.tsx's GA question in English, its copy handed in
 * by the English layout from messages/en/consent.json (a client file may not import an English catalog,
 * clientImports.test.ts). The same stored choice (lib/analyticsConsent.ts, this host's localStorage), so a visitor who
 * answered on a Korean page is not asked here, nor the reverse. The Meta pixel stays off on English pages until the owner
 * says: this banner names Google alone, asks only while there is no choice at all (needsChoice would ask forever once a
 * pixel is built in, a question this banner cannot answer), and its 허용 does not cover the pixel (a Korean page asks for
 * that). As ConsentBanner: from the GA revision by the browser's clock, nothing on the server, not a modal, 허용 and 거부
 * the same button.
 */
export function EnConsentBanner({ copy }: { copy: EnConsentCopy }) {
  const ask = useSyncExternalStore(subscribeChoice, () => GA_MEASUREMENT_ID !== "" && gaRevisionInForce() && readChoice() === null, () => false);
  if (!ask) return null;
  return (
    <section className={s.banner} aria-labelledby="consent-title">
      <h2 id="consent-title" className={s.title}>
        {copy.title}
      </h2>
      <p className={s.body}>
        {copy.body}{" "}
        <Link href={hrefIn("en", "/privacy")} className={s.more}>
          {copy.more}
        </Link>
      </p>
      <div className={s.actions}>
        <Button variant="secondary" size="md" onClick={() => chooseAnalytics("granted", false)}>
          {copy.allow}
        </Button>
        <Button variant="secondary" size="md" onClick={() => chooseAnalytics("denied", false)}>
          {copy.deny}
        </Button>
      </div>
    </section>
  );
}
