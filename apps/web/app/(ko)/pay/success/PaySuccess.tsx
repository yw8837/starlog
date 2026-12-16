"use client";

import { useEffect, useRef, useState } from "react";
import { trackMetaPurchase } from "@/components/seo/MetaPixel";
import { Button } from "@/components/ui/Button";
import { loginHref, refreshAccount } from "@/lib/account/client";
import { trackKoPurchaseSoon } from "@/lib/analytics.ko";
import { withQuery } from "@/lib/account/returnTo";
import { getJson, postJson, type ApiError, type ApiResult } from "@/lib/reading/api";
import { describeApiError, type ErrorView } from "@/lib/reading/errors";
import s from "../pay.module.css";

type PaySuccessProps = {
  paymentKey: string;
  orderId: string;
  amount: string;
  navigate?: (url: string) => void;
  /** the first wait before the order's status is asked (ms); later waits grow (pollSchedule) */
  pollMs?: number;
  /** how long the plain "결제를 마무리하고 있어요" line stays before the calm explanation and its buttons (ms) */
  slowMs?: number;
};

type Paid = { status: "paid"; returnTo: string; signedIn: boolean; productId?: string };

/** The only answers that end the page: Toss refused, or the server cannot read the request. Anything else may still be charged. */
const FINAL = new Set(["PAY_FAILED", "BAD_REQUEST"]);
/** Keep asking a little past the server's 15 minutes, after which a confirm that never landed is decided. */
export const WAIT_MS = 16 * 60_000;
/** Toss keeps an approval open for 10 minutes: an order still `created` is confirmed again until then. */
export const CONFIRM_WINDOW_MS = 10 * 60_000;
/** After this long without an answer the page explains itself and offers 다시 확인하기 and 내 정보 (F-01). */
const SLOW_MS = 20_000;

/**
 * The waits between status checks: `firstMs`, then half as long again each time, at most 3×
 * `firstMs` (5 s → 15 s), until `totalMs`. PAY_LIMITER allows 20 a minute per IP and a shared
 * network shares it; a check may confirm once more as well, so the page asks rarely.
 */
export function pollSchedule(firstMs: number, totalMs: number = WAIT_MS): number[] {
  const delays: number[] = [];
  let next = firstMs;
  for (let total = 0; total < totalMs; total += delays[delays.length - 1]!) {
    delays.push(next);
    next = Math.min(Math.round(next * 1.5), firstMs * 3);
  }
  return delays;
}

const LATE: ErrorView = {
  title: "결제를 아직 확인하지 못했어요",
  body: "확인되지 않은 결제는 청구되지 않아요. 결제가 확인됐다면 내 정보의 결제 내역과 결제한 풀이에 나타나요.",
  action: null,
};
const NO_DETAILS: ErrorView = { title: "결제 결과는 내 정보에서 볼 수 있어요", body: "결제가 끝났다면 결제 내역과 결제한 풀이에 나타나요.", action: null };

/**
 * Toss's successUrl (spec 5.3). It confirms on the server, then goes back to the reading with
 * ?unlock=paid, and the reading opens. Only a refusal (PAY_FAILED) or an unreadable request ends
 * it; any other answer (a lost connection, 5xx, 429, PAY_PENDING) may still be charged, so it asks
 * for the order's status, less and less often (about every 15 s), and confirms again an order still
 * `created` while Toss holds the approval (safe to repeat), so a server that comes back still
 * confirms it. After SLOW_MS it says the payment is safe and offers 다시 확인하기 (a check now) and
 * 내 정보, so the screen always has a way out (F-01). Neither call needs the session (M5): in a browser without it (a card app or
 * KakaoTalk handing over) the page says the payment went through and asks for a login, which
 * returns to the reading and opens it. paymentKey, orderId and amount leave the address bar as soon
 * as they are read.
 */
export function PaySuccess({ paymentKey, orderId, amount, navigate = (url) => window.location.replace(url), pollMs = 5000, slowMs = SLOW_MS }: PaySuccessProps) {
  const [pending, setPending] = useState(false);
  const [slow, setSlow] = useState(false);
  /** Ends the wait before the next status check: 다시 확인하기. */
  const wake = useRef<(() => void) | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [loginTo, setLoginTo] = useState<string | null>(null);
  /** After a refusal: the reading the payment was for, to try another card from (F3). */
  const [back, setBack] = useState<string | null>(null);
  // What the page needs, kept from the first render: the address bar no longer has it.
  const payment = useRef({ paymentKey, orderId, amount });
  const started = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowMs);
    return () => clearTimeout(timer);
  }, [slowMs]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const { paymentKey, orderId, amount } = payment.current;
    const url = new URL(window.location.href);
    if (["paymentKey", "orderId", "amount"].some((key) => url.searchParams.has(key))) {
      for (const key of ["paymentKey", "orderId", "amount"]) url.searchParams.delete(key);
      window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
    }
    if (!paymentKey || !orderId || !amount) {
      setError(NO_DETAILS);
      return;
    }
    // A buyer who has left the page (내 정보로 가기) is not pulled back: opening the reading would start writing it and
    // end its refund (review M1, 2026-10-16). The payment stays in 내 정보, unopened.
    const finish = async (paid: { returnTo: string; signedIn?: boolean; productId?: string }) => {
      if (!alive.current) return;
      // Sales 2026-11-10 item 7: only where the visitor allowed the Meta pixel (it checks), once per order. Leaving the
      // page would drop it, so the reading opens once it has gone (at most about 2 s; at once where the pixel is off).
      const sent = trackMetaPurchase(orderId, Number(amount));
      // GA's purchase (lib/analytics.ko.ts): only with the visitor's consent, once per order; waits for gtag at most 3 s, then
      // for gtag.js's event_callback at most 2.5 s, so the move below never drops a queued hit.
      const counted = trackKoPurchaseSoon({ orderId, productId: paid.productId, amountKrw: Number(amount) });
      const target = withQuery(paid.returnTo, { unlock: "paid" });
      if (paid.signedIn === false) return setLoginTo(loginHref(target));
      void refreshAccount();
      await Promise.all([sent, counted]);
      if (alive.current) navigate(target);
    };
    const confirm = (): Promise<ApiResult<Paid>> => postJson<Paid>("/api/pay/confirm", { paymentKey, orderId, amount: Number(amount) });
    /** Nothing was charged: say why, and find the way back to the reading. */
    const fail = (view: ErrorView, returnTo?: string) => {
      if (!alive.current) return;
      setError(view);
      if (returnTo) return setBack(returnTo);
      void getJson<{ returnTo: string }>(`/api/pay/orders?id=${encodeURIComponent(orderId)}`).then((res) => {
        if (res.ok && alive.current) setBack(res.data.returnTo);
      });
    };
    /** A final answer: a refusal leads back to the reading; an unreadable request only to 내 정보. */
    const end = (error: ApiError) => (error.code === "PAY_FAILED" ? fail(describeApiError(error)) : alive.current && setError(describeApiError(error)));
    void (async () => {
      const res = await confirm();
      if (res.ok) return finish(res.data);
      if (FINAL.has(res.error.code)) return end(res.error);
      setPending(true);
      const since = Date.now();
      for (const delay of pollSchedule(pollMs)) {
        await new Promise<void>((resolve) => {
          const done = () => {
            clearTimeout(timer);
            wake.current = null;
            resolve();
          };
          const timer = setTimeout(done, delay);
          wake.current = done;
        });
        if (!alive.current) return;
        const status = await getJson<{ status: string; returnTo: string; signedIn: boolean; productId?: string }>(`/api/pay/orders?id=${encodeURIComponent(orderId)}`);
        if (!status.ok) {
          if (status.error.code === "BAD_REQUEST") return setError(describeApiError(status.error));
          continue;
        }
        if (status.data.status === "paid") return finish(status.data);
        if (status.data.status === "failed") return fail({ title: "결제를 마치지 못했어요", body: "청구된 금액은 없어요.", action: "retry" }, status.data.returnTo);
        if (status.data.status === "created" && Date.now() - since < CONFIRM_WINDOW_MS) {
          // The confirm never landed (Toss keeps the approval open for 10 minutes): again.
          const again = await confirm();
          if (again.ok) return finish(again.data);
          if (FINAL.has(again.error.code)) return end(again.error);
        }
      }
      if (alive.current) setError(LATE);
    })();
  }, [navigate, pollMs]);

  return (
    <div className={s.screen} aria-busy={!loginTo && !error}>
      {/* F-14: the page's one h1; the panels below carry the visible titles. */}
      <h1 className="sr-only">결제 확인</h1>
      {loginTo ? (
        <div role="status" className={s.panel}>
          <p className={s.title}>결제했어요</p>
          <p>이 브라우저에서는 로그인되어 있지 않아요. 결제한 계정으로 로그인하면 바로 열려요.</p>
          <Button href={loginTo} block>
            로그인하고 풀이 열기
          </Button>
        </div>
      ) : error ? (
        <div role="alert" className={s.panel}>
          <p className={s.title}>{error.title}</p>
          {error.body ? <p>{error.body}</p> : null}
          {back ? (
            <Button href={back} block>
              풀이로 돌아가기
            </Button>
          ) : null}
          <Button href="/me" variant="secondary" block>
            내 정보로 가기
          </Button>
        </div>
      ) : slow ? (
        <div role="status" className={s.panel}>
          <p className={s.title}>결제를 확인하고 있어요</p>
          <p>확인이 조금 늦어지고 있어요. 결제는 안전해요. 확인되면 바로 풀이로 넘어가고, 확인되지 않은 결제는 청구되지 않아요.</p>
          <Button block onClick={() => wake.current?.()}>
            다시 확인하기
          </Button>
          <Button href="/me" variant="secondary" block>
            내 정보로 가기
          </Button>
        </div>
      ) : (
        <p role="status" className={s.status}>
          {pending ? "결제를 확인하고 있어요" : "결제를 마무리하고 있어요"}
        </p>
      )}
    </div>
  );
}
