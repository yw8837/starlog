"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { isEnglishReturnHere } from "@/lib/i18n/enHost";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import s from "../../policy.module.css";

export interface EnPayFailProps {
  /** `?order=` of the address ("" when none or malformed) */
  orderId: string;
  copy: typeof payCopy;
  links: { account: string };
}

/** An English page to go back to: /en, /en/… or /en?…, or any page path on the English host (lib/i18n/enHost.ts). */
const english = (path: unknown): path is string => isEnglishReturnHere(path);

/**
 * Where a payment that was cancelled or refused comes back (plan 2026-12-07 task 7.2). The address keeps only `?order=`
 * before anything else runs, as on the success page. Dodo also returns here on cancel, so it never says nothing was charged; a link back to the reading the order was for
 * (its English returnTo, GET /api/pay/orders?id=, no session needed) and one to the account.
 */
export function EnPayFail({ orderId, copy, links }: EnPayFailProps) {
  const [back, setBack] = useState<string | null>(null);

  useLayoutEffect(() => {
    const clean = `${window.location.pathname}${orderId ? `?order=${encodeURIComponent(orderId)}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` !== clean) window.history.replaceState(window.history.state, "", clean);
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    void fetch(`/api/pay/orders?id=${encodeURIComponent(orderId)}`, { cache: "no-store" })
      .then(async (res) => {
        const body = (await res.json()) as { returnTo?: unknown };
        if (alive && res.ok && english(body.returnTo)) setBack(body.returnTo);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [orderId]);

  return (
    <article className={s.doc}>
      <h1 className={s.title}>{copy.fail.title}</h1>
      <p className={s.meta}>{copy.fail.body}</p>
      <section className={s.notice}>
        {back ? (
          <p>
            <a href={back}>{copy.fail.back}</a>
          </p>
        ) : null}
        <p>
          <a href={links.account}>{copy.fail.account}</a>
        </p>
      </section>
    </article>
  );
}
