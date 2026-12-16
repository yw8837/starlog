"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { trackEnOrderPurchase } from "@/lib/analytics.en";
import { enPublicPath, isEnglishReturnHere } from "@/lib/i18n/enHost";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import s from "../../policy.module.css";

export interface EnTossSuccessProps {
  /** Toss's `orderId`, `paymentKey` and `amount` of the address (each checked by the page) */
  orderId: string;
  /**
   * Absent on a reload of the cleaned address (`?order=<id>&via=toss`, review S1): the payment key is gone, so the order is
   * only asked for (GET /api/pay/orders?id=, which settles a Toss order with Toss), never confirmed again.
   */
  paymentKey?: string;
  amount?: number;
  copy: typeof payCopy;
  /** `login`: the English sign-in page; `?next=` the reading is added once paid */
  links: { account: string; login: string };
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
  /** tests: the waits before asking again while the payment is pending or unanswered */
  retryMs?: readonly number[];
}

type View = "finishing" | "checking" | "late" | "signIn" | "noOrder" | "failed" | "refunding" | "refunded";

const replace = (url: string) => window.location.replace(url);
/** An English page to go back to: /en, /en/… or /en?…, or any page path on the English host (lib/i18n/enHost.ts). */
const english = (path: unknown): path is string => isEnglishReturnHere(path);
const RETRY_MS = [1_500, 3_000, 6_000, 12_000] as const;

/** The address this page leaves itself at: the order, and that it is a Toss return (page.tsx renders this view again for it). */
export const tossReturnAddress = (pathname: string, orderId: string): string => `${pathname}?order=${encodeURIComponent(orderId)}&via=toss`;

/** Asks once: POST /api/pay/confirm with Toss's values, or (no payment key) GET /api/pay/orders?id=. No answer: status 0. */
async function ask(orderId: string, confirm: { paymentKey: string; amount: number } | null): Promise<{ status: number; body: Record<string, unknown> }> {
  try {
    const res = confirm
      ? await fetch("/api/pay/confirm", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ paymentKey: confirm.paymentKey, orderId, amount: confirm.amount }),
          cache: "no-store",
        })
      : await fetch(`/api/pay/orders?id=${encodeURIComponent(orderId)}`, { cache: "no-store" });
    const read: unknown = await res.json().catch(() => ({}));
    return { status: res.status, body: read && typeof read === "object" ? (read as Record<string, unknown>) : {} };
  } catch {
    return { status: 0, body: {} };
  }
}

/**
 * Where the Toss widget returns the buyer of an English order (plan 2026-12-07 task 10.1, STARLOG_INTL_PROVIDER=toss). Before
 * anything else the address keeps only `?order=<id>&via=toss` (Toss appends the payment key; `via` makes a reload come back
 * here, not to the Dodo view: review S1). Then POST /api/pay/confirm, the Korean checkout's confirm: the order's own won
 * amount is checked there, Toss confirms, the reading is granted to the order's account once; safe to repeat. Paid → the
 * order's English returnTo (or sign in first, when this browser holds another session or none); PAY_PENDING or no answer →
 * asked again a few times, then "Check again"; PAY_FAILED → the payment did not go through; anything else → this payment is
 * not found. The server's (Korean) message is never shown (B12).
 * On a reload (no payment key) only the order is asked for, GET /api/pay/orders?id= (no session needed; it settles a Toss
 * order still being confirmed with Toss): paid as above; failed, refunding or refunded said so; created or confirming asked
 * again, then "Check again"; an unknown order is not found.
 */
export function EnTossSuccess({ orderId, paymentKey, amount, copy, links, navigate = replace, retryMs = RETRY_MS }: EnTossSuccessProps) {
  const [view, setView] = useState<View>("finishing");
  const [round, setRound] = useState(0);
  /** paid while this browser is not signed in to the paying account: where the reading opens after signing in */
  const [next, setNext] = useState(enPublicPath("/"));

  useLayoutEffect(() => {
    const clean = tossReturnAddress(window.location.pathname, orderId);
    if (`${window.location.pathname}${window.location.search}` !== clean) window.history.replaceState(window.history.state, "", clean);
  }, [orderId]);

  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const confirm = paymentKey !== undefined && amount !== undefined ? { paymentKey, amount } : null;
    const check = async (attempt: number) => {
      // no answer (status 0): asked again below
      const { status, body } = await ask(orderId, confirm);
      if (!alive) return;
      if (status === 200 && body.status === "paid") {
        await trackEnOrderPurchase(orderId);
        if (!alive) return;
        const target = english(body.returnTo) ? body.returnTo : enPublicPath("/");
        if (body.signedIn === false) {
          setNext(target);
          return setView("signIn");
        }
        return navigate(target);
      }
      if (body.code === "PAY_FAILED") return setView("failed");
      // the order as GET answers it (a reload): its settled state
      const settled = body.status;
      if (!confirm && status === 200 && (settled === "failed" || settled === "refunding" || settled === "refunded")) return setView(settled);
      if (status >= 400 && status < 500 && body.code !== "PAY_PENDING" && body.code !== "RATE_LIMIT") return setView("noOrder");
      const wait = retryMs[attempt];
      if (wait === undefined) return setView("late");
      setView("checking");
      timer = setTimeout(() => void check(attempt + 1), wait);
    };
    void check(0);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, paymentKey, amount, navigate, retryMs, round]);

  const account = (
    <p>
      <a href={links.account}>{copy.success.account}</a>
    </p>
  );
  return (
    <article className={s.doc}>
      <h1 className={s.title}>{copy.success.title}</h1>
      {view === "finishing" || view === "checking" ? (
        <p role="status">{view === "finishing" ? copy.success.finishing : copy.success.checking}</p>
      ) : view === "late" ? (
        <section className={s.notice}>
          <p role="status">{copy.success.late}</p>
          <Button
            block
            onClick={() => {
              setView("checking");
              setRound((n) => n + 1);
            }}
          >
            {copy.success.checkAgain}
          </Button>
          {account}
        </section>
      ) : view === "signIn" ? (
        <section className={s.notice}>
          <p>{copy.success.signInLead}</p>
          <Button href={`${links.login}?${new URLSearchParams({ next })}`} block>
            {copy.success.signIn}
          </Button>
        </section>
      ) : (
        <section className={s.notice}>
          <p role="alert">{view === "noOrder" ? copy.success.noOrder : copy.success[view]}</p>
          {account}
        </section>
      )}
    </article>
  );
}
