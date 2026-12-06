"use client";

import { usePathname } from "next/navigation";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { GA_CONFIG, GA_MEASUREMENT_ID, type GaPage, gaDisableKey, gaPage, gaScriptSrc, gaTitlePending } from "@/lib/analytics";
import { readChoice, subscribeChoice } from "@/lib/analyticsConsent";
import { gaRevisionInForce } from "@/lib/legal";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

/** How long a page view waits for its page's title (see below). */
const TITLE_WAIT_MS = 1500;

/** GA may run: an ID, the revision in force, and 허용 in storage (read again when a page view waited: 거부 may have come from another tab). */
const allowed = (id: string) => id !== "" && gaRevisionInForce() && readChoice() === "granted";

/**
 * GA4 for both hosts, from the root layout, only for a visitor who allowed it (lib/analyticsConsent.ts) and only once
 * the privacy revision that discloses it is in force (lib/legal.ts GA_REVISION_DATE), by this browser's clock. Nothing
 * on the server (the pages are cached for a year). A choice made later applies without a reload: 허용 loads gtag.js
 * and counts the page on screen, 거부 sets the ga-disable flag so the gtag already loaded sends nothing more.
 *
 * Page views are sent here, one per pathname (not for a hash or a title change), with the redacted fields of
 * lib/analytics.ts gaPage; they are also `set` first so any other event gtag sends carries them, not the raw address.
 * The config sends no page view of its own, and the stream's enhanced measurement is off. `id` is for tests: "" renders nothing.
 *
 * Next may put a page's <title> in after the route has changed (streamed metadata): while the document has no title of
 * its own for the page (lib/analytics.ts gaTitlePending), the page view waits for one, TITLE_WAIT_MS at most, then goes
 * with the title then present. Leaving the page, 거부 or unmounting cancels the wait.
 *
 * `locale`: the English layout's "en" (plan 2026-12-02 7.4), a `locale` parameter on the config, the set and every
 * page_view, so English traffic reads apart. The Korean layout passes none, and its calls are as before.
 */
export function GoogleAnalytics({ id = GA_MEASUREMENT_ID, locale }: { id?: string; locale?: string }) {
  const on = useSyncExternalStore(subscribeChoice, () => allowed(id), () => false);
  const pathname = usePathname();
  /**
   * The page on screen, followed while GA is off too, so the first page_view after 허용 has the right referrer; with
   * its address and the page before, to read its title again when the page view goes.
   */
  const page = useRef<{ pathname: string; href: string; before: GaPage | null; ga: GaPage } | null>(null);
  /** The pathname of the last page_view sent; null while GA is off. */
  const sent = useRef<string | null>(null);

  useEffect(() => {
    if (page.current?.pathname !== pathname) {
      const href = window.location.href;
      const before = page.current?.ga ?? null;
      page.current = { pathname, href, before, ga: gaPage(href, document.title, document.referrer, before) };
    }
    const flags = window as unknown as Record<string, unknown>;
    if (!on) {
      // 거부 here already set it (lib/analyticsConsent.ts); this covers one made in another tab.
      if (window.gtag) flags[gaDisableKey(id)] = true;
      sent.current = null;
      return;
    }
    if (sent.current === pathname) return;
    const current = page.current;
    const send = () => {
      // 거부 in another tab since this render read 허용 (at once or during the wait), before this tab's storage event has
      // re-rendered it: nothing, flag untouched (review L4).
      if (!allowed(id)) return;
      sent.current = pathname;
      current.ga = gaPage(current.href, document.title, document.referrer, current.before);
      flags[gaDisableKey(id)] = false;
      const fresh = !window.gtag;
      if (fresh) {
        const dataLayer = (window.dataLayer = window.dataLayer ?? []);
        // gtag.js reads Arguments objects from the data layer, not arrays.
        window.gtag = function gtag() {
          // eslint-disable-next-line prefer-rest-params
          dataLayer.push(arguments);
        };
        window.gtag("js", new Date());
      }
      const gtag = window.gtag!;
      const fields = locale ? { ...current.ga.fields, locale } : current.ga.fields;
      gtag("set", fields);
      if (fresh) gtag("config", id, locale ? { ...GA_CONFIG, locale } : GA_CONFIG);
      gtag("event", "page_view", fields);
    };
    if (!gaTitlePending(current.href, document.title, current.before)) {
      send();
      return;
    }
    const here = window.location.pathname;
    const settle = () => {
      observer.disconnect();
      clearTimeout(timer);
      // Left already: Next changes the address in the commit that puts the next page's title in, before this cleanup.
      if (window.location.pathname !== here) return;
      send();
    };
    const observer = new MutationObserver(() => {
      if (!gaTitlePending(current.href, document.title, current.before)) settle();
    });
    // The whole document: a late streamed <title> may land outside the head before React hoists it.
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    const timer = setTimeout(settle, TITLE_WAIT_MS);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      // Not sent: the next run for this pathname (back to it, 허용 again) sends it.
      if (sent.current !== pathname) sent.current = null;
    };
  }, [on, pathname, id, locale]);

  return on ? <Script src={gaScriptSrc(id)} strategy="afterInteractive" /> : null;
}
