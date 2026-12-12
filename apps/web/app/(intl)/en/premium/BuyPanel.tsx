"use client";

import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { Button } from "@/components/ui/Button";
import type { AccountState } from "@/lib/account/client";
import type api from "@/lib/i18n/messages/en/api.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";
import s from "./premium.en.module.css";

/**
 * What a start screen shows where a purchase is needed, as the English tarot result decides it (EnTarotResult.tsx): the sales
 * flag (NEXT_PUBLIC_EN_SALES) and its lines, handed in by the server page (a client file may not import an English catalog).
 */
export interface SaleState {
  sales: boolean;
  /** messages/en/pay.json: notOnSale, orders.held, oneTime */
  notOnSale: string;
  held: string;
  oneTime: string;
  /** the launch-notify form for this reading while sales are off (NEXT_PUBLIC_EN_NOTIFY), else null */
  notify: { copy: typeof notifyCopy; sourcePath: string } | null;
}

/** A purchase of `productId` held for the operator (a dispute, a refund under review): it opens nothing and must not be bought again. */
export const heldFor = (account: AccountState | null | undefined, productId: string): boolean =>
  account?.user?.unused.some((lot) => lot.productId === productId && lot.held === true) === true;

/**
 * The buy state: a held purchase says so (no Open, no pay); with sales on, the checkout (and `also`, a second way to buy it,
 * such as the set); with sales off, the not-on-sale line and the notify form. The owner pass and an unopened purchase never
 * reach here (they open the reading), so an owner's or a reviewer's purchase opens with sales off too (design 10, steps 3-4).
 */
export function BuyPanel({
  productId,
  held,
  sale,
  errors,
  lead,
  checkout,
  also,
}: {
  productId: string;
  held: boolean;
  sale: SaleState;
  errors: typeof api;
  /** the line above the checkout (with sales on) */
  lead: string;
  checkout: { label: string; href: string };
  also?: { label: string; href: string };
}) {
  if (held) return <p role="status">{sale.held}</p>;
  if (!sale.sales) {
    return (
      <>
        <p role="status">{sale.notOnSale}</p>
        {sale.notify ? <EnNotifyForm copy={sale.notify.copy} errors={errors} productId={productId} sourcePath={sale.notify.sourcePath} /> : null}
      </>
    );
  }
  return (
    <>
      <p>{lead}</p>
      <Button href={checkout.href} block trailing="→">
        {checkout.label}
      </Button>
      <p className={s.note}>{sale.oneTime}</p>
      {also ? (
        <Button href={also.href} variant="secondary" block>
          {also.label}
        </Button>
      ) : null}
    </>
  );
}
