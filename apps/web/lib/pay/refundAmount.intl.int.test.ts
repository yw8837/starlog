import { describe, expect, it } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { deliverUnlock, entitlements, lockPaidLotForRefund, refundTarget, reserveUnlock } from "./ledger";
import type { OrderRow } from "./orders";
import type { PayMode } from "./providers/types";
import { paidSale, seedUser } from "@/lib/testing/sales";

/**
 * Refund maths by currency (plan 2026-12-07 task 2.8, design 3.3): a set's refund is its price less the single price of each
 * reading it keeps, both in the order's currency. The four rows of design 3.3 in cents, through each of the three callers
 * (the refund lock, refundTarget, the amount entitlements shows); the same four in won equal today's numbers.
 */

const NOW = Date.parse("2026-12-01T03:00:00Z"); // 12:00 KST, the set's first day
const NY = "newyear-2027";
const MATCH = "match";

type Sale = { locale: "ko" | "en"; mode: PayMode; modes: string[]; payMode: "live" | null };
const USD: Sale = { locale: "en", mode: "dodo_live", modes: ["dodo_live"], payMode: null };
const KRW: Sale = { locale: "ko", mode: "live", modes: ["live", "play"], payMode: "live" };

async function setWith(sale: Sale, opened: string[]): Promise<{ db: D1Binding; order: OrderRow }> {
  const db = migratedTestD1();
  await seedUser(db);
  const order = await paidSale(db, { productId: "set-2027", locale: sale.locale, mode: sale.mode, now: NOW });
  let at = NOW;
  for (const productId of opened) {
    const reserved = await reserveUnlock(db, {
      userId: "u_1", productId, currency: "paid", now: ++at, payMode: sale.payMode, modes: sale.modes, locale: sale.locale, earmarked: true,
    });
    if (!reserved.ok) throw new Error(`${productId} not reserved`);
    expect(await deliverUnlock(db, { unlockId: reserved.unlockId, readingId: `r_${productId}`, now: ++at })).toBe("delivered");
  }
  return { db, order };
}

/** What each caller says the order refunds now: the amount shown, the lock's amount, then the target while it is refunding. */
async function amounts(sale: Sale, opened: string[]) {
  const { db, order } = await setWith(sale, opened);
  const shown = (await entitlements(db, "u_1", NOW + 10, sale.locale)).unused.map((item) => item.refundable);
  const lock = await lockPaidLotForRefund(db, order.id, NOW + 11);
  const target = await refundTarget(db, order);
  return { shown, lock: lock?.amount ?? null, target };
}

describe("refund maths by the order's currency (design 3.3)", () => {
  it("a dollar set: 1999 whole, 700 with 신년 opened, 1000 with 궁합 opened, nothing with both", async () => {
    expect(await amounts(USD, [])).toEqual({ shown: [1999, 1999], lock: 1999, target: 1999 });
    expect(await amounts(USD, [NY])).toEqual({ shown: [700], lock: 700, target: 700 });
    expect(await amounts(USD, [MATCH])).toEqual({ shown: [1000], lock: 1000, target: 1000 });
    expect(await amounts(USD, [NY, MATCH])).toEqual({ shown: [], lock: null, target: 0 });
  });

  it("a won set: the same four rows as today (18,900 / 4,000 / 11,000 / 0)", async () => {
    expect(await amounts(KRW, [])).toEqual({ shown: [18900, 18900], lock: 18900, target: 18900 });
    expect(await amounts(KRW, [NY])).toEqual({ shown: [4000], lock: 4000, target: 4000 });
    expect(await amounts(KRW, [MATCH])).toEqual({ shown: [11000], lock: 11000, target: 11000 });
    expect(await amounts(KRW, [NY, MATCH])).toEqual({ shown: [], lock: null, target: 0 });
  });

  it("refundTarget without a currency (today's Korean callers) counts in won", async () => {
    const { db, order } = await setWith(KRW, [NY]);
    expect(await lockPaidLotForRefund(db, order.id, NOW + 11)).toMatchObject({ amount: 4000 });
    expect(await refundTarget(db, { id: order.id, amount_krw: order.amount_krw })).toBe(4000);
  });
});
