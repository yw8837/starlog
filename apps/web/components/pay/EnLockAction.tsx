"use client";

import { useEffect } from "react";
import { methodFor } from "@/app/(intl)/en/premium/openMethod";
import { Button } from "@/components/ui/Button";
import { useAccount } from "@/lib/account/client";
import { trackEnWhenReady } from "@/lib/analytics.en";
import s from "./EnLock.module.css";

/**
 * The one way on of a lock with sales on (plan 2026-12-07 task 8.6, review B2): the checkout link, unless this signed-in account
 * already holds this reading paid and unopened (an unheld English lot, or one being opened with a purchase: premium/openMethod.ts
 * methodFor), when it is "Open" to the reading's start page instead, so a buyer who closed the tab before coming back from the
 * checkout never pays twice. A lot of it on hold (a dispute, a refund under review) shows the on-hold line and no checkout link,
 * so a payment under review is not paid again. While the account is asked, or for a visitor, the checkout link. Copy comes from
 * the server lock.
 */
export function EnLockAction({
  product,
  checkoutHref,
  openHref,
  copy,
}: {
  product: string;
  checkoutHref: string;
  openHref: string;
  copy: { cta: string; open: string; held: string; onHold: string };
}) {
  const account = useAccount();
  // design 11: the lock was on screen (nothing is sent without the visitor's consent, lib/analytics.en.ts)
  useEffect(() => trackEnWhenReady("lock_view", { item_id: product }), [product]);
  if (account && methodFor(account, product) === "paid") {
    return (
      <>
        <p className={s.soon}>{copy.held}</p>
        <Button href={openHref} block>
          {copy.open}
        </Button>
      </>
    );
  }
  if (account?.user?.unused.some((lot) => lot.productId === product && lot.held === true)) {
    return (
      <p role="status" className={s.soon}>
        {copy.onHold}
      </p>
    );
  }
  return (
    <Button href={checkoutHref} block>
      {copy.cta}
    </Button>
  );
}
