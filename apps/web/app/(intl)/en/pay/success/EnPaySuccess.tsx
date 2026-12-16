"use client";

import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { trackEnOrderPurchase } from "@/lib/analytics.en";
import { enPublicPath, isEnglishReturnHere } from "@/lib/i18n/enHost";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import s from "../../policy.module.css";

export interface EnPaySuccessProps {
  /** `?order=` of the address ("" when none or malformed) */
  orderId: string;
  copy: typeof payCopy;
  links: { account: string; signIn: string };
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
  /** tests: the first wait between two asks (it doubles up to 15 s) */
  pollMs?: number;
  /** after this long the slow line shows */
  slowMs?: number;
  /** after this long it stops asking and offers "Check again" */
  waitMs?: number;
}

/**
 * One member per kind, each a single literal: TypeScript drops a union member only once its whole `kind` type is ruled out, so
 * a member holding several kinds stayed in after the render's checks and hid `back` (TS2339).
 */
type View =
  | { kind: "finishing" }
  | { kind: "checking" }
  | { kind: "slow" }
  | { kind: "late" }
  | { kind: "signIn" }
  | { kind: "noOrder" }
  | { kind: "failed"; back: string | null }
  | { kind: "refunding"; back: string | null }
  | { kind: "refunded"; back: string | null };

const MAX_POLL_MS = 15_000;
const replace = (url: string) => window.location.replace(url);
/** An English page to go back to: /en, /en/… or /en?…, or any page path on the English host (lib/i18n/enHost.ts). */
const english = (path: unknown): path is string => isEnglishReturnHere(path);

/** The order's English returnTo by GET /api/pay/orders?id= (no session needed), or null. */
async function returnToOf(orderId: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/pay/orders?id=${encodeURIComponent(orderId)}`, { cache: "no-store" });
    const body = (await res.json()) as { returnTo?: unknown };
    return res.ok && english(body.returnTo) ? body.returnTo : null;
  } catch {
    return null;
  }
}

/**
 * Where Dodo sends the buyer back (plan 2026-12-07 task 7.2, design 5.4 and 11). Before anything else (a layout effect runs
 * before every passive one, the route tracker's and analytics' too) the address keeps only `?order=`: Dodo appends
 * payment_id, status and the buyer's email. The address's `status` is never believed: POST /api/pay/dodo/confirm asks Dodo
 * and the ledger. Paid → the order's English returnTo; PAY_PENDING → ask again with a growing wait; PAY_FAILED → by the
 * body's status, refused or being refunded (Dodo charges at checkout: no line ever says nothing was charged); LOGIN_REQUIRED → sign in with the account that paid. The
 * server's message is never shown (B12).
 */
export function EnPaySuccess({
  orderId,
  copy,
  links,
  navigate = replace,
  pollMs = 1_500,
  slowMs = 20_000,
  waitMs = 16 * 60_000,
}: EnPaySuccessProps) {
  const [view, setView] = useState<View>({ kind: orderId ? "finishing" : "noOrder" });
  const [round, setRound] = useState(0);

  useLayoutEffect(() => {
    const clean = `${window.location.pathname}${orderId ? `?order=${encodeURIComponent(orderId)}` : ""}`;
    if (`${window.location.pathname}${window.location.search}` !== clean) window.history.replaceState(window.history.state, "", clean);
  }, [orderId]);

  const confirm = useCallback(async (): Promise<{ status: number; body: Record<string, unknown> } | null> => {
    try {
      const res = await fetch("/api/pay/dodo/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ orderId }),
        cache: "no-store",
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      return { status: res.status, body: body && typeof body === "object" ? body : {} };
    } catch {
      return null;
    }
  }, [orderId]);

  useEffect(() => {
    if (!orderId) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const ask = async (attempt: number) => {
      const answer = await confirm();
      if (!alive) return;
      const body: Record<string, unknown> = answer?.body ?? {};
      const { code, status, returnTo } = body;
      if (answer && answer.status === 200 && status === "paid") {
        await trackEnOrderPurchase(orderId);
        return navigate(english(returnTo) ? returnTo : enPublicPath("/"));
      }
      if (code === "LOGIN_REQUIRED") return setView({ kind: "signIn" });
      if (code === "PAY_FAILED") {
        const kind = status === "refunding" || status === "refunded" ? status : "failed";
        setView({ kind, back: null });
        const back = await returnToOf(orderId);
        if (alive && back) setView({ kind, back });
        return;
      }
      if (answer && answer.status >= 400 && answer.status < 500 && code !== "PAY_PENDING" && code !== "RATE_LIMIT") {
        return setView({ kind: "noOrder" });
      }
      // pending, or not answered (network, 5xx, rate limit): ask again until the wait runs out
      const elapsed = Date.now() - started;
      if (elapsed >= waitMs) return setView({ kind: "late" });
      setView({ kind: elapsed >= slowMs ? "slow" : "checking" });
      timer = setTimeout(() => void ask(attempt + 1), Math.min(pollMs * 2 ** attempt, MAX_POLL_MS));
    };
    void ask(0);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, confirm, navigate, pollMs, slowMs, waitMs, round]);

  const account = (
    <p>
      <a href={links.account}>
        {copy.success.account}
      </a>
    </p>
  );
  return (
    <article className={s.doc}>
      <h1 className={s.title}>{copy.success.title}</h1>
      {view.kind === "finishing" || view.kind === "checking" ? (
        <p role="status">{view.kind === "finishing" ? copy.success.finishing : copy.success.checking}</p>
      ) : view.kind === "slow" || view.kind === "late" ? (
        <section className={s.notice}>
          <p role="status">{view.kind === "slow" ? copy.success.slow : copy.success.late}</p>
          {view.kind === "late" ? (
            <Button
              block
              onClick={() => {
                setView({ kind: "checking" });
                setRound((n) => n + 1);
              }}
            >
              {copy.success.checkAgain}
            </Button>
          ) : null}
          {account}
        </section>
      ) : view.kind === "signIn" ? (
        <section className={s.notice}>
          <p>{copy.success.signInLead}</p>
          <Button href={links.signIn} block>
            {copy.success.signIn}
          </Button>
        </section>
      ) : view.kind === "noOrder" ? (
        <section className={s.notice}>
          <p role="alert">{copy.success.noOrder}</p>
          {account}
        </section>
      ) : (
        <section className={s.notice}>
          <p role="alert">{copy.success[view.kind]}</p>
          {view.back ? (
            <p>
              <a href={view.back}>
                {copy.success.back}
              </a>
            </p>
          ) : null}
          {account}
        </section>
      )}
    </article>
  );
}
