"use client";

import type { AccountUser } from "@/lib/account/client";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import type productsCopy from "@/lib/i18n/messages/en/products.json";
import { formatMoney } from "@/lib/i18n/money";
import { switchPath } from "@/lib/i18n/paths";
import s from "./EnAccountView.module.css";

export interface EnDeleteNoticeCopy {
  copy: typeof payCopy.deleteNotice;
  products: typeof productsCopy;
}

const fill = (line: string, values: Record<string, string>) => line.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

/**
 * What deleting a Google account from the English screen does to its purchases (plan 2026-12-07 task 7.6, design 5.8), from
 * the English account answer (/api/me?locale=en): each unopened English order and what its deletion refunds (a set's two
 * readings as one order, its refund counted once; one whose refund is under way (`noRefund: "refunding"`) says so; an order held for the operator, `held`, refunds nothing: the deletion sets
 * it aside, lib/account/deletion.ts), a reading being opened (the delete button waits, EnAccountView), how long
 * payment records are kept, and, when the account also bought on the Korean site or holds its unused signup gift
 * (`otherLocaleGift`, forfeited by a deletion), that those are closed, refunded or removed too,
 * with the Korean account page as the way out (hrefLang="ko", data-locale-exit, as the Korean-language link makes it).
 * Each amount in its order's own currency (`currencyCode` of /api/me?locale=en: dollars through Dodo, won through Toss, plan
 * 2026-12-07 task 10.1); an answer without one is a dollar order, as every English order was before Toss.
 */
export function EnDeleteNotice({ user, copy, products }: EnDeleteNoticeCopy & { user: AccountUser }) {
  const nameOf = (id: string) => (Object.hasOwn(products, id) ? products[id as keyof typeof products].name : id);
  const orders = new Map<string, { names: string[]; refund: number | null; currency: "KRW" | "USD"; held: boolean; refunding: boolean }>();
  for (const item of user.unused) {
    const order = orders.get(item.orderId) ?? { names: [], refund: null, currency: item.currencyCode ?? "USD", held: false, refunding: false };
    order.names.push(nameOf(item.productId));
    if (order.refund === null && item.refundAmount) order.refund = item.refundAmount;
    if (item.held) order.held = true;
    if (item.noRefund === "refunding") order.refunding = true;
    orders.set(item.orderId, order);
  }
  const records = Boolean(user.paymentRecords || user.otherLocaleRecords || orders.size > 0);
  const korean = Boolean(user.otherLocaleRecords || user.otherLocaleGift);
  if (!records && !korean && user.opening.length === 0) return null;
  return (
    <div>
      {orders.size > 0 ? (
        <>
          <p id="delete-refunds">{copy.refunds}</p>
          <ul aria-labelledby="delete-refunds">
            {[...orders].map(([orderId, order]) => {
              const product = order.names.join(" + ");
              return (
                <li key={orderId}>
                  {order.held
                    ? fill(copy.heldLine, { product })
                    : order.refund
                      ? fill(copy.refundLine, { product, amount: formatMoney(order.refund, order.currency, "en") })
                      : order.refunding
                        ? fill(copy.refundingLine, { product })
                        : fill(copy.noRefundLine, { product })}
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {user.opening.length > 0 ? <p role="alert">{copy.opening}</p> : null}
      {records ? <p className={s.muted}>{copy.records}</p> : null}
      {korean ? (
        <p>
          {user.otherLocaleRecords ? `${copy.otherLocale} ` : ""}
          {user.otherLocaleGift ? `${copy.otherLocaleGift} ` : ""}
          <a href={switchPath("/me", "ko")} hrefLang="ko" data-locale-exit="" className={s.link}>
            {copy.otherLocaleLink}
          </a>
        </p>
      ) : null}
    </div>
  );
}
