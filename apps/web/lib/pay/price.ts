import "server-only";
import { INTL_USD_CENTS, type CurrencyCode } from "@/lib/intlPrice";
import { productById, type ProductId } from "./catalog";

/**
 * What an order costs, by market (design 3.2). The market comes from the page's locale when the order is made, never from
 * the IP, and is stored on the order. `amount` is in the currency's smallest unit (원, cents).
 */

export type Market = "kr" | "intl";
export type ProviderId = "toss" | "dodo" | "play" | "mock";

export interface Price {
  amount: number;
  currencyCode: CurrencyCode;
  provider: ProviderId;
}

/**
 * Korea: the catalog's won through Toss, as today. Abroad: cents through Dodo, the catalog's won through Toss (the
 * alternate), or nothing while no provider is set.
 */
export function priceFor(productId: ProductId, market: Market, intlProvider: "dodo" | "toss" | null): Price | null {
  const product = productById(productId);
  if (!product) return null;
  if (market === "intl" && intlProvider === "dodo") return { amount: INTL_USD_CENTS[productId], currencyCode: "USD", provider: "dodo" };
  if (market === "intl" && intlProvider === null) return null;
  return { amount: product.krw, currencyCode: "KRW", provider: "toss" };
}

/** One reading's single price in `currencyCode`, for the refund maths of a set (design 3.3); undefined for an unknown id. */
export function unitPrice(productId: string, currencyCode: CurrencyCode): number | undefined {
  if (currencyCode === "KRW") return productById(productId)?.krw;
  return Object.hasOwn(INTL_USD_CENTS, productId) ? INTL_USD_CENTS[productId as ProductId] : undefined;
}
