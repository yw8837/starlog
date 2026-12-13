"use client";

import { useEffect, useId, useRef, useState } from "react";
import { methodFor } from "@/app/(intl)/en/premium/openMethod";
import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { Button } from "@/components/ui/Button";
import { refreshAccount, useAccount } from "@/lib/account/client";
import { trackEn } from "@/lib/analytics.en";
import { payApiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import { formatMoney } from "@/lib/i18n/money";
import { getJson, postJson } from "@/lib/reading/api";
import { isPaymentWindowClosed, loadTossSdk, type TossWidgets } from "@/lib/tossWidget";
import s from "../../policy.module.css";

export interface EnCheckoutViewProps {
  /**
   * Its English name and line (messages/en/products.json), its price already formatted (the Toss variant: the won price the
   * page shows until the status answers with the one the order is charged; null for none), and for the set the names of its
   * two readings.
   */
  product: { id: string; name: string; summary: string; price: string | null; includes: readonly string[] };
  /** "toss": STARLOG_INTL_PROVIDER=toss, the Toss widget variant, priced in won: plan 2026-12-07 task 10.1, design B6; absent for Dodo */
  provider?: "toss";
  /** An English page (the server checks the /en prefix again) the reading opens on after the payment. */
  returnTo: string;
  /** The reading's start page (lib/enStart.ts), where a lot already held opens; null for the set (two lots, opened apart). */
  openHref?: string | null;
  copy: typeof payCopy;
  errors: typeof apiCopy;
  /** `account`: /en/me, where a set's readings already held open (each its own lot). */
  links: { terms: string; refund: string; signIn: string; account?: string };
  /** The launch-notify form while sales are closed, in a build with NEXT_PUBLIC_EN_NOTIFY on; null otherwise. */
  notify: { copy: typeof notifyCopy; sourcePath: string } | null;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
}

/** The status answer's extras in the Toss variant: the won price the order is charged, and what the widget needs (signed in, open). */
interface TossStatus {
  price?: { amount?: unknown; currencyCode?: unknown };
  toss?: { clientKey?: unknown; customerKey?: unknown };
}

interface TossOrder {
  orderId?: unknown;
  amount?: unknown;
  currencyCode?: unknown;
  successUrl?: unknown;
  failUrl?: unknown;
}

/** One widget per page: the SDK renders into these by CSS selector (useId's colons would not select). */
const METHODS_ID = "en-payment-methods";
const AGREEMENT_ID = "en-payment-agreement";
/**
 * The English widget variants, made by the owner in the Toss admin before Toss takes English orders (docs/runbook-payments.md
 * section 14; review re-check): the widget has no language option, and the Korean "DEFAULT"/"AGREEMENT" variants render Korean
 * methods and terms. Until these exist the widget fails to render and the checkout shows widgetError, never a Korean widget.
 */
const EN_WIDGET_VARIANTS = { methods: "EN_METHODS", agreement: "EN_AGREEMENT" } as const;

/**
 * The English checkout's body (plan 2026-12-07 task 7.1, design 4 and 10). It asks GET /api/pay/intl/status whether this
 * visitor may buy now (the page cannot ask lib/pay itself); closed, or unreadable, it shows no pay button but the
 * not-on-sale line and the notify form. Open, a signed-in buyer ticks the consent box (the order's `ack`, kept as
 * withdrawal_ack_at) and the one button POSTs /api/pay/orders with locale "en", then follows the provider's redirectUrl; a
 * visitor is asked to sign in first. The orders API stays the real gate. Errors are worded by code from api.json, never the
 * server's (Korean) message (B12). Copy comes from the server page: a client file may not import an English catalog.
 * The Toss variant (task 10.1, `provider: "toss"`): the status is asked with `?product=`, and its answer gives the price in won
 * (shown in won only, with "Charged in Korean won.", design B6) and, for a signed-in buyer while open, the Toss widget's keys; the
 * widget (lib/tossWidget.ts, the Korean checkout's loader) renders its payment methods and terms here. The button orders as
 * before; an order whose amount or currency is not the price shown stops before Toss; then the widget's payment window, which
 * returns to the English success page (confirmed by /api/pay/confirm against the order's own amount) or fail page. Under
 * STARLOG_PAY=mock (no client key) there is no widget: the success page is called with a mock payment, as on the Korean checkout.
 */
export function EnCheckoutView({ product, returnTo, openHref = null, provider, copy, errors, links, notify, navigate = (url) => window.location.assign(url) }: EnCheckoutViewProps) {
  const id = useId();
  const account = useAccount();
  /** undefined while asked */
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toss = provider === "toss";
  /** the Toss variant: the won price from the status answer (null until then, or when it gave none) */
  const [krw, setKrw] = useState<number | null>(null);
  /** the Toss variant: the widget's keys (clientKey null under STARLOG_PAY=mock) */
  const [keys, setKeys] = useState<{ clientKey: string | null; customerKey: string } | null>(null);
  /** the Toss variant: the widget is rendered */
  const [rendered, setRendered] = useState(false);
  const widgets = useRef<TossWidgets | null>(null);

  useEffect(() => {
    let alive = true;
    const url = toss ? `/api/pay/intl/status?${new URLSearchParams({ product: product.id })}` : "/api/pay/intl/status";
    void getJson<{ open?: unknown } & TossStatus>(url).then((res) => {
      if (!alive) return;
      setOpen(res.ok && res.data.open === true);
      if (!toss || !res.ok) return;
      const { price, toss: widget } = res.data;
      if (price && price.currencyCode === "KRW" && typeof price.amount === "number" && price.amount > 0) setKrw(price.amount);
      if (widget && typeof widget.customerKey === "string" && (widget.clientKey === null || typeof widget.clientKey === "string")) {
        setKeys({ clientKey: widget.clientKey, customerKey: widget.customerKey });
      }
    });
    return () => {
      alive = false;
    };
  }, [toss, product.id]);

  const user = account?.user;
  const signedIn = Boolean(user);
  /** the Toss variant may pay: its widget is rendered, or the mock (no client key) needs none */
  const ready = rendered || keys?.clientKey === null;

  // The Toss widget, once a signed-in buyer may pay: its methods and Toss's own terms, at the won price shown. A run cleaned up
  // (StrictMode's second mount, new keys or price, leaving the page) renders nothing more and destroys what it rendered, the
  // SDK's own destroy() of each rendered part, so the next run can render into the same elements.
  useEffect(() => {
    if (!toss || !keys || keys.clientKey === null || krw === null || !open || !signedIn) return;
    let cancelled = false;
    let shown: unknown[] = [];
    const destroy = (parts: unknown[]) => {
      for (const part of parts) {
        const remove = (part as { destroy?: unknown } | null)?.destroy;
        if (typeof remove === "function") void Promise.resolve(remove.call(part)).catch(() => {});
      }
    };
    const clientKey = keys.clientKey;
    void (async () => {
      try {
        if (!clientKey) throw new Error("no client key");
        const TossPayments = await loadTossSdk();
        if (cancelled) return;
        const created = TossPayments(clientKey).widgets({ customerKey: keys.customerKey });
        await created.setAmount({ currency: "KRW", value: krw });
        if (cancelled) return;
        shown = await Promise.all([
          created.renderPaymentMethods({ selector: `#${METHODS_ID}`, variantKey: EN_WIDGET_VARIANTS.methods }),
          created.renderAgreement({ selector: `#${AGREEMENT_ID}`, variantKey: EN_WIDGET_VARIANTS.agreement }),
        ]);
        if (cancelled) return destroy(shown);
        widgets.current = created;
        setRendered(true);
      } catch {
        if (!cancelled) setError(copy.checkout.widgetError);
      }
    })();
    return () => {
      cancelled = true;
      destroy(shown);
      shown = [];
      widgets.current = null;
      setRendered(false);
    };
  }, [toss, keys, krw, open, signedIn, copy.checkout.widgetError]);

  /** The Toss variant after the order: the order must be the price shown, then the widget's payment window (or the mock's success). */
  const payWithToss = async (order: TossOrder) => {
    const { orderId, amount, currencyCode, successUrl, failUrl } = order;
    if (typeof orderId !== "string" || typeof successUrl !== "string" || typeof failUrl !== "string") {
      setBusy(false);
      return setError(payApiLine(errors, "PAY_UNAVAILABLE"));
    }
    if (currencyCode !== "KRW" || amount !== krw) {
      setBusy(false);
      return setError(copy.checkout.priceChanged);
    }
    // design 11: the order exists and is the price shown; the buyer goes on to pay (nothing is sent without consent)
    trackEn("checkout_start", { item_id: product.id });
    if (keys?.clientKey === null) {
      return navigate(`${successUrl}?${new URLSearchParams({ paymentType: "NORMAL", orderId, paymentKey: `mock_${orderId}`, amount: String(amount) })}`);
    }
    try {
      await widgets.current!.requestPayment({ orderId, orderName: product.name, successUrl, failUrl });
    } catch (failure) {
      setBusy(false);
      // The buyer closed the window: stay here quietly. Anything else is a real failure.
      if (!isPaymentWindowClosed(failure)) setError(copy.checkout.windowError);
    }
  };

  const pay = async () => {
    if (!consent || busy || (toss && !ready)) return;
    setBusy(true);
    setError("");
    const res = await postJson<{ redirectUrl?: unknown } & TossOrder>("/api/pay/orders", { productId: product.id, returnTo, ack: true, locale: "en" });
    if (toss && res.ok) return payWithToss(res.data);
    if (res.ok && typeof res.data.redirectUrl === "string") {
      trackEn("checkout_start", { item_id: product.id });
      return navigate(res.data.redirectUrl);
    }
    setBusy(false);
    if (res.ok) return setError(payApiLine(errors, "PAY_UNAVAILABLE"));
    setError(payApiLine(errors, res.error.code, res.error));
    if (res.error.code === "LOGIN_REQUIRED") void refreshAccount();
  };

  // review B2: a buyer who closed the tab before coming back from the provider holds the reading already; say so before paying
  const holds = Boolean(openHref && account && methodFor(account, product.id) === "paid");
  // a set's readings are two lots of their own (set: true); a single reading's lots carry its id
  const isSet = product.includes.length > 0;
  const mine = (user?.unused ?? []).filter((lot) => (isSet ? lot.set === true : lot.productId === product.id));
  // a lot on hold (a dispute, a refund under review): no second payment while it is looked into
  const onHold = !holds && mine.some((lot) => lot.held === true);
  const setHeld = isSet && !onHold && Boolean(links.account) && mine.some((lot) => !lot.held);
  return (
    <article className={s.doc} aria-labelledby={`${id}-title`}>
      <h1 id={`${id}-title`} className={s.title}>
        {copy.checkout.title}
      </h1>
      <section aria-labelledby={`${id}-product`}>
        <h2 id={`${id}-product`}>{product.name}</h2>
        <p>{product.summary}</p>
        {product.includes.length > 0 ? (
          <>
            <p id={`${id}-includes`}>{copy.checkout.setIncludes}</p>
            <ul aria-labelledby={`${id}-includes`}>
              {product.includes.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          </>
        ) : null}
        {toss ? (
          krw === null && !product.price ? null : (
            <>
              <p>{krw === null ? product.price : formatMoney(krw, "KRW", "en")}</p>
              <p>{copy.checkout.chargedInWon}</p>
            </>
          )
        ) : (
          <p>{product.price}</p>
        )}
        <p>{copy.oneTime}</p>
      </section>
      <p className={s.meta}>{copy.checkout.refundSummary}</p>
      <p className={s.meta}>{toss ? copy.processorWindow : copy.processor}</p>
      <p className={s.meta}>
        <a href={links.terms}>{copy.terms}</a> · <a href={links.refund}>{copy.refundPolicy}</a>
      </p>

      {open === undefined ? (
        <p role="status">{copy.checkout.checking}</p>
      ) : !open ? (
        <section className={s.notice}>
          <p role="status">{copy.notOnSale}</p>
          {notify ? <EnNotifyForm copy={notify.copy} errors={errors} productId={product.id} sourcePath={notify.sourcePath} /> : null}
        </section>
      ) : account === null ? (
        <p role="alert">{copy.checkout.loadError}</p>
      ) : account === undefined ? (
        <p role="status">{copy.checkout.checking}</p>
      ) : !user ? (
        <section className={s.notice}>
          <p>{copy.checkout.signInLead}</p>
          {account.login ? (
            <Button href={links.signIn} block>
              {copy.checkout.signIn}
            </Button>
          ) : (
            <p>{copy.checkout.signInUnavailable}</p>
          )}
        </section>
      ) : (
        <section className={s.notice}>
          {holds && openHref ? (
            <div data-en-held="">
              <p role="status">{copy.checkout.held}</p>
              <Button href={openHref} block>
                {copy.checkout.open}
              </Button>
            </div>
          ) : setHeld && links.account ? (
            <div data-en-held="">
              <p role="status">{copy.checkout.setHeld}</p>
              <Button href={links.account} block>
                {copy.checkout.openAccount}
              </Button>
            </div>
          ) : null}
          {onHold ? (
            <p role="status" data-en-on-hold="">
              {copy.orders.held}
            </p>
          ) : (
            <>
              <p>
                <input id={`${id}-consent`} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />{" "}
                <label htmlFor={`${id}-consent`}>{copy.checkout.consent}</label>
              </p>
              {toss && keys ? (
                keys.clientKey === null ? (
                  <p data-en-toss-mock="">{copy.checkout.testPayment}</p>
                ) : (
                  <>
                    <div id={METHODS_ID} data-en-toss-widget="" />
                    <div id={AGREEMENT_ID} data-en-toss-widget="" />
                  </>
                )
              ) : null}
              <Button block disabled={!consent || busy || (toss && !ready)} onClick={() => void pay()}>
                {busy ? copy.checkout.paying : copy.checkout.pay}
              </Button>
              {error ? <p role="alert">{error}</p> : null}
            </>
          )}
        </section>
      )}

      <p className={s.notice}>{copy.disclaimer}</p>
    </article>
  );
}
