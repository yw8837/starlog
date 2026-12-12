"use client";

import { useEffect, useId, useState } from "react";
import { methodFor } from "@/app/(intl)/en/premium/openMethod";
import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { Button } from "@/components/ui/Button";
import { refreshAccount, useAccount } from "@/lib/account/client";
import { payApiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import { getJson, postJson } from "@/lib/reading/api";
import s from "../../policy.module.css";

export interface EnCheckoutViewProps {
  /** Its English name and line (messages/en/products.json), its dollar price already formatted, and for the set the names of its two readings. */
  product: { id: string; name: string; summary: string; price: string; includes: readonly string[] };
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

/**
 * The English checkout's body (plan 2026-12-07 task 7.1, design 4 and 10). It asks GET /api/pay/intl/status whether this
 * visitor may buy now (the page cannot ask lib/pay itself); closed, or unreadable, it shows no pay button but the
 * not-on-sale line and the notify form. Open, a signed-in buyer ticks the consent box (the order's `ack`, kept as
 * withdrawal_ack_at) and the one button POSTs /api/pay/orders with locale "en", then follows the provider's redirectUrl; a
 * visitor is asked to sign in first. The orders API stays the real gate. Errors are worded by code from api.json, never the
 * server's (Korean) message (B12). Copy comes from the server page: a client file may not import an English catalog.
 */
export function EnCheckoutView({ product, returnTo, openHref = null, copy, errors, links, notify, navigate = (url) => window.location.assign(url) }: EnCheckoutViewProps) {
  const id = useId();
  const account = useAccount();
  /** undefined while asked */
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    void getJson<{ open?: unknown }>("/api/pay/intl/status").then((res) => {
      if (alive) setOpen(res.ok && res.data.open === true);
    });
    return () => {
      alive = false;
    };
  }, []);

  const pay = async () => {
    if (!consent || busy) return;
    setBusy(true);
    setError("");
    const res = await postJson<{ redirectUrl?: unknown }>("/api/pay/orders", { productId: product.id, returnTo, ack: true, locale: "en" });
    if (res.ok && typeof res.data.redirectUrl === "string") return navigate(res.data.redirectUrl);
    setBusy(false);
    if (res.ok) return setError(payApiLine(errors, "PAY_UNAVAILABLE"));
    setError(payApiLine(errors, res.error.code, res.error));
    if (res.error.code === "LOGIN_REQUIRED") void refreshAccount();
  };

  const user = account?.user;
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
        <p>{product.price}</p>
        <p>{copy.oneTime}</p>
      </section>
      <p className={s.meta}>{copy.checkout.refundSummary}</p>
      <p className={s.meta}>{copy.processor}</p>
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
              <Button block disabled={!consent || busy} onClick={() => void pay()}>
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
