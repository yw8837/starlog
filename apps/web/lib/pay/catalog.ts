import { SITE } from "@/lib/config";

/**
 * What can be bought, at what price. The server takes every amount from here; a request only names
 * a product id. Client-safe (display prices, unlock offers).
 */

export type StandardProductId = "tarot" | "saju";
export type ProductId = StandardProductId | "tarot-deep" | "match" | "newyear-2027" | typeof SET_PRODUCT_ID;

/** The 2027 신년운세 + 프리미엄 궁합 set (SITE.price.set): one order, one reading of each. */
export const SET_PRODUCT_ID = "set-2027";

export interface Product {
  id: ProductId;
  name: string;
  /** Toss orderName, 100 characters at most */
  orderName: string;
  krw: number;
  /** a generator exists, so a purchase can be delivered (every product has one since P5) */
  deliverable: boolean;
  /** first moment it may be sold (ms), for a product that opens later */
  opensAt?: number;
  /** first moment it may no longer be sold (ms), for a product with a sales window */
  closesAt?: number;
  /** a set: the readings one purchase opens, one of each (otherwise the product itself) */
  includes?: readonly ProductId[];
}

/** The signup gift opens one full reading of this product, and of no other (owner 2026-10-08). */
export const GIFT_PRODUCT: StandardProductId = "tarot";

/** The signup gift can be used through the end of the KST day this many days after it arrives (spec 14, default 1). */
export const GIFT_DAYS = 90;

/**
 * A paid reading never opened can be refunded on the buyer's request (환불받기) through the end of
 * the KST day this many days after the payment (paid 10-06 → through 10-13). Company-side failures
 * and account deletion are not limited by it.
 */
export const REFUND_DAYS = 7;

const STANDARD: Product[] = [
  { id: "tarot", name: "타로 전체 풀이", orderName: `${SITE.nameKo} 타로 전체 풀이`, krw: SITE.price.tarotStandardKrw, deliverable: true },
  { id: "saju", name: "사주 전체 풀이", orderName: `${SITE.nameKo} 사주 전체 풀이`, krw: SITE.price.sajuStandardKrw, deliverable: true },
];

const instant = (iso: string) => (iso ? Date.parse(iso) : undefined);

const PREMIUM: Product[] = SITE.price.premium.map((premium) => {
  const opensAt = instant(premium.opensAt);
  const closesAt = instant(premium.closesAt);
  return {
    id: premium.id as ProductId,
    name: premium.name,
    orderName: `${SITE.nameKo} ${premium.name}`,
    krw: premium.krw,
    // P5: the generators exist; STARLOG_PREMIUM still decides who may order (lib/premium/flags.ts).
    deliverable: true,
    ...(opensAt !== undefined ? { opensAt } : {}),
    ...(closesAt !== undefined ? { closesAt } : {}),
  };
});

const SET: Product = {
  id: SITE.price.set.id,
  name: SITE.price.set.name,
  orderName: `${SITE.nameKo} ${SITE.price.set.name}`,
  krw: SITE.price.set.krw,
  deliverable: true,
  opensAt: Date.parse(SITE.price.set.opensAt),
  // Sold no longer than 2027 신년운세 itself.
  closesAt: PREMIUM.find((product) => product.id === "newyear-2027")!.closesAt!,
  includes: SITE.price.set.includes,
};

export const PRODUCTS: readonly Product[] = [...STANDARD, ...PREMIUM, SET];

/** The readings one purchase of `product` opens, one paid lot each: a set's readings, or the product itself. */
export function lotProducts(product: Product): readonly ProductId[] {
  return product.includes ?? [product.id];
}

/**
 * What refunding a purchase's unopened readings returns, in 원 (owner 2026-11-10; 전자상거래법 제17조 제2항 제5호 단서: a
 * set is divisible): its price, less the single price of each of its readings kept (opened, being opened, or given back after
 * it was cut off), less what was refunded before. A set with one reading opened refunds the other's part: 18,900 − 14,900 =
 * 4,000원 once the 신년운세 was opened, 18,900 − 7,900 = 11,000원 once the 궁합 was. Never below 0; an unknown reading kept
 * refunds nothing.
 * `unit`: a reading's single price in the order's currency (lib/pay/price.ts unitPrice: this catalog's won, or the English
 * cents of lib/intlPrice.ts for a USD order, design 3.3); the catalog's won by default.
 * Limitation: `price` is what the order recorded (orders.amount_krw, in its currency), but each kept reading's single price
 * is today's price table (this catalog for KRW, lib/intlPrice.ts INTL_USD_CENTS for USD): no per-reading price is stored
 * with an order. A single price changed in either table while a set is inside its refund window changes what that set
 * refunds (and its refund target); the runbook says never to (docs/runbook-payments.md section 10).
 */
export function refundAmount(price: number, kept: readonly string[], refunded = 0, unit: (id: string) => number | undefined = (id) => productById(id)?.krw): number {
  const keptKrw = kept.reduce((sum, id) => sum + (unit(id) ?? price), 0);
  return Math.max(0, price - keptKrw - refunded);
}

export function productById(id: string): Product | null {
  return PRODUCTS.find((product) => product.id === id) ?? null;
}

export function standardProduct(kind: StandardProductId): Product {
  return productById(kind)!;
}

/** A new order may be created for it now. */
export function sellable(product: Product, now: number): boolean {
  return product.deliverable && (product.opensAt === undefined || product.opensAt <= now) && (product.closesAt === undefined || now < product.closesAt);
}
